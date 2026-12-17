-- Ejecutar una vez desde el editor SQL de Supabase.
begin;
create schema matriz_privado;
revoke all on schema matriz_privado from public, anon, authenticated;
grant usage on schema matriz_privado to authenticated;

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 24)
);

create table public.partidas (
  id uuid primary key default gen_random_uuid(),
  base_roja smallint not null check (base_roja between 1 and 7),
  creada timestamptz not null default now(),
  azul uuid not null references public.perfiles(id),
  rojo uuid references public.perfiles(id),
  estado text not null default 'esperando' check (estado in ('esperando','en_curso','finalizada')),
  resultado text check (resultado in ('azul','rojo','empate')),
  version integer not null default 0 check (version >= 0),
  cambios jsonb not null default '[]',
  check (azul <> rojo),
  check ((estado = 'esperando') = (rojo is null)),
  check ((estado = 'finalizada') = (resultado is not null))
);
create index partidas_azul on public.partidas(azul);
create index partidas_rojo on public.partidas(rojo);
create index partidas_abiertas on public.partidas(creada) where estado <> 'finalizada';

create table public.casillas (
  partida_id uuid references public.partidas(id) on delete cascade,
  fila smallint check (fila between 0 and 8),
  columna smallint check (columna between 0 and 8),
  valor smallint check (valor between -5 and 5), -- null representa un obstáculo
  primary key (partida_id, fila, columna)
);

alter table public.perfiles enable row level security;
alter table public.partidas enable row level security;
alter table public.casillas enable row level security;

revoke all on public.perfiles, public.partidas, public.casillas from public, anon, authenticated;
grant select on public.perfiles, public.partidas, public.casillas to authenticated;
create policy ver_nombres on public.perfiles for select to authenticated using (true);
create policy ver_salas on public.partidas for select to authenticated
  using (estado = 'esperando' or (select auth.uid()) in (azul, rojo));
create policy ver_tablero on public.casillas for select to authenticated
  using (exists (select 1 from public.partidas p
    where p.id = partida_id and (select auth.uid()) in (p.azul, p.rojo)));

-- Las escrituras solo se permiten en estas operaciones concretas. El esquema
-- privado queda fuera de la Data API y las funciones fijan su ruta de búsqueda.
create function matriz_privado.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles(id, nombre)
  values (new.id, btrim(new.raw_user_meta_data->>'nombre'));
  return new;
end;
$$;
create trigger matriz_alta after insert on auth.users
  for each row when (new.raw_user_meta_data->>'matriz' = 'true')
  execute function matriz_privado.crear_perfil();

-- Alta voluntaria para cuentas de Auth que aún no tienen jugador.
create function matriz_privado.crear_perfil_matriz(p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  insert into public.perfiles(id, nombre) values (auth.uid(), btrim(p_nombre))
    on conflict (id) do nothing;
end;
$$;

create function public.crear_perfil_matriz(p_nombre text) returns void
language sql set search_path = '' as $$ select matriz_privado.crear_perfil_matriz(p_nombre) $$;

revoke execute on function public.crear_perfil_matriz(text), matriz_privado.crear_perfil_matriz(text)
  from public, anon, authenticated;
grant execute on function public.crear_perfil_matriz(text), matriz_privado.crear_perfil_matriz(text)
  to authenticated;

create function matriz_privado.crear_partida(p_tablero jsonb, p_base_roja integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  partida uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  insert into public.partidas(azul, base_roja) values (auth.uid(), p_base_roja) returning id into partida;
  -- WITH ORDINALITY numera desde 1. La matriz de JavaScript empieza en 0.
  insert into public.casillas(partida_id, fila, columna, valor)
    select partida, f - 1, c - 1, v::smallint
    from jsonb_array_elements(p_tablero) with ordinality as filas(datos, f)
    cross join lateral jsonb_array_elements_text(datos) with ordinality as columnas(v, c);
  if (select count(*) from public.casillas where partida_id = partida) <> 81 then
    raise exception 'Matriz incompleta';
  end if;
  return partida;
end;
$$;

create function matriz_privado.unirse(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Solo un UPDATE puede encontrar la plaza libre.
  update public.partidas set rojo = auth.uid(), estado = 'en_curso', version = 1
    where id = p_id and estado = 'esperando' and azul <> auth.uid();
  if not found then raise sqlstate 'PT409' using message = 'Plaza no disponible'; end if;
end;
$$;

create function matriz_privado.guardar_jugada(
  p_id uuid, p_version integer, p_cambios jsonb, p_resultado text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  partida public.partidas;
  origen smallint;
  afectadas integer;
begin
  -- El bloqueo dura hasta el final de esta llamada. Otra partida usa otra fila.
  select * into partida from public.partidas
    where id = p_id and auth.uid() in (azul, rojo) for update;
  if not found then raise insufficient_privilege; end if;
  if partida.estado <> 'en_curso' or partida.version is distinct from p_version then
    raise sqlstate 'PT409' using message = 'Versión desactualizada';
  end if;
  if jsonb_array_length(p_cambios) is distinct from 2 then
    raise exception 'Se requieren dos casillas';
  end if;

  -- Autorización sobre el origen persistido. El cliente calcula ambos valores.
  select valor into origen from public.casillas where partida_id = p_id
    and fila = (p_cambios->0->>'fila')::int and columna = (p_cambios->0->>'columna')::int;
  if origen is null or origen = 0 or (origen > 0) <> (auth.uid() = partida.azul) then
    raise insufficient_privilege;
  end if;

  update public.casillas c set valor = d.valor
    from jsonb_to_recordset(p_cambios) as d(fila int, columna int, valor smallint)
    where c.partida_id = p_id and c.fila = d.fila and c.columna = d.columna
      and d.valor is not null;
  get diagnostics afectadas = row_count;
  if afectadas <> 2 then raise exception 'Par de casillas incorrecto'; end if;

  update public.partidas set version = version + 1, cambios = p_cambios,
    resultado = p_resultado, estado = case when p_resultado is null then 'en_curso' else 'finalizada' end
    where id = p_id returning * into partida;
  return to_jsonb(partida);
end;
$$;

-- Solo se expone el agregado. Cada partida terminada cuenta una vez por jugador.
create function matriz_privado.ranking() returns jsonb
language sql stable security definer set search_path = '' as $$
  with resultados as (
    select azul as jugador, resultado, 'azul' as color from public.partidas where estado = 'finalizada'
    union all
    select rojo, resultado, 'rojo' from public.partidas where estado = 'finalizada'
  ), totales as (
    select p.id, p.nombre,
      count(*) filter (where r.resultado = r.color) as ganadas,
      count(*) filter (where r.resultado not in (r.color, 'empate')) as perdidas,
      count(*) filter (where r.resultado = 'empate') as empatadas
    from public.perfiles p left join resultados r on p.id = r.jugador
    where auth.uid() is not null
    group by p.id
  )
  select coalesce(jsonb_agg(t order by ganadas desc, nombre, id), '[]') from totales t;
$$;

-- Entradas REST de tipo invoker. Se conceden solo los permisos necesarios.
create function public.crear_partida(p_tablero jsonb, p_base_roja integer) returns uuid
language sql set search_path = '' as $$ select matriz_privado.crear_partida(p_tablero, p_base_roja) $$;
create function public.unirse(p_id uuid) returns void
language sql set search_path = '' as $$ select matriz_privado.unirse(p_id) $$;
create function public.guardar_jugada(p_id uuid, p_version integer, p_cambios jsonb, p_resultado text)
returns jsonb language sql set search_path = '' as $$
  select matriz_privado.guardar_jugada(p_id, p_version, p_cambios, p_resultado)
$$;
create function public.ranking() returns jsonb
language sql stable set search_path = '' as $$ select matriz_privado.ranking() $$;

revoke execute on all functions in schema matriz_privado from public, anon, authenticated;
revoke execute on function public.crear_partida, public.unirse, public.guardar_jugada,
  public.ranking from public, anon, authenticated;
grant execute on function matriz_privado.crear_partida, matriz_privado.unirse,
  matriz_privado.guardar_jugada, matriz_privado.ranking,
  public.crear_partida, public.unirse, public.guardar_jugada, public.ranking to authenticated;

-- Un evento de partidas lleva la versión y los dos cambios juntos.
alter publication supabase_realtime add table public.partidas;
create extension if not exists pg_cron;
alter table public.partidas add column vence timestamptz;
create index partidas_reloj on public.partidas(vence) where estado='en_curso';

create function matriz_privado.reloj() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.estado='esperando' and new.estado='en_curso' then
    new.vence := clock_timestamp() + interval '60 seconds';
  elsif old.estado='en_curso' and new.cambios <> '[]'::jsonb
      and clock_timestamp() >= old.vence then
    -- El error también revierte la escritura previa de las dos casillas.
    raise sqlstate 'PT409' using message='Tiempo agotado';
  end if;
  return new;
end $$;
revoke all on function matriz_privado.reloj() from public, anon, authenticated;
create trigger matriz_reloj before update on public.partidas
for each row execute function matriz_privado.reloj();

-- El signo de la suma indica quién tiene más fuerza.
create function matriz_privado.cerrar_vencidas() returns void
language sql set search_path = '' as $$
  update public.partidas p set estado='finalizada', version=version+1,
    cambios='[]'::jsonb,
    resultado=(select case when sum(valor)>0 then 'azul'
                           when sum(valor)<0 then 'rojo' else 'empate' end
               from public.casillas where partida_id=p.id)
  where p.id in (select id from public.partidas where estado='en_curso'
                 and vence <= statement_timestamp() for update skip locked);
$$;
revoke all on function matriz_privado.cerrar_vencidas() from public, anon, authenticated;
select cron.schedule('matriz-cierre','1 second','select matriz_privado.cerrar_vencidas()');
-- Limitar el historial de este trabajo a un día.
select cron.schedule('matriz-limpiar-reloj','17 * * * *',$job$
  delete from cron.job_run_details where jobid=(select jobid from cron.job where jobname='matriz-cierre')
  and end_time < now()-interval '1 day'
$job$);
commit;
