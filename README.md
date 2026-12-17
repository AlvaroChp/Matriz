# Matriz

[Jugar en línea](https://matriz-sigma-rust.vercel.app/#registro) · [Iniciar sesión](https://matriz-sigma-rust.vercel.app/#acceso) · [Jugar contra la máquina](https://matriz-sigma-rust.vercel.app/)

Proyecto de Desarrollo Web en Entorno Cliente de segundo de DAW. Dos jugadores se enfrentan en un tablero de 9 × 9. Cada uno controla cinco fichas. Para ganar hay que entrar en la base rival con cualquier ficha.

La página se puede abrir sin cuenta para jugar contra la máquina. Con una cuenta de Matriz se puede crear una partida, entrar en la de un compañero, volver a una partida abierta y consultar el ranking.

## Puesta en marcha

Usa Git, Node.js 24 y npm. Desde la carpeta del proyecto ejecuta lo siguiente.

```bash
npm ci
npm run hooks
npm run dev
```

Abre la dirección que indique Vite, normalmente [localhost en el puerto 5173](http://localhost:5173). Para probar la máquina basta con estos pasos. Si ya hay un archivo `.env.local` configurado, consérvalo. En una copia nueva prepara Supabase como se explica más abajo.

### Rutas

La navegación se hace con el fragmento de la URL y el evento `hashchange`. Recargar una partida online conserva su identificador.

| Ruta | Pantalla |
| --- | --- |
| `#maquina` | Partida local, también disponible sin cuenta |
| `#acceso` | Correo electrónico y contraseña |
| `#registro` | Acceso rápido de invitado con nombre y alias, sin contraseña |
| `#cuenta` | Nombre de 2 a 24 caracteres, correo y contraseña de al menos 8 caracteres |
| `#inicio` | Sala, partidas abiertas, acceso a la máquina y ranking |
| `#partida/<uuid>` | Partida online de la que el usuario forma parte |

Sin sesión, entrar en una ruta protegida lleva al acceso. Al abrir la dirección sin fragmento, se muestra la sala si hay sesión y el tablero local en caso contrario. El botón **Cómo jugar** resume las reglas.

## Cómo se juega

- El azul empieza abajo y el rojo arriba. Ambos tienen fichas de 1, 2, 3, 4 y 5, que suman 15 puntos de fuerza por equipo.
- Selecciona una ficha propia y usa **WASD** o las **flechas** (W ↑, A ←, S ↓, D →). También puedes pulsar una casilla marcada. La ficha sigue seleccionada mientras sobreviva. Para cambiar de ficha pulsa otra de tu equipo. Puedes avanzar una casilla arriba, abajo, a la izquierda o a la derecha. Un bloque rayado o una ficha aliada impiden el paso.
- Si eliges una casilla ocupada por el rival, se produce un combate. **Se resta la fuerza menor de la mayor. El ganador queda en la casilla atacada.** La menor desaparece. Si son iguales, desaparecen las dos.
- Los dos jugadores pueden actuar a la vez, sin turnos ni límite de duración. El cliente deja pasar al menos 250 ms entre jugadas de cada jugador, tanto con teclado como con ratón.
- Gana quien llega a la bandera rival. No puedes pisar tu propia base. Al conquistar una bandera termina la partida y la base queda vacía. Si desaparecen las dos últimas en el mismo combate, hay empate. La partida finalizada queda bloqueada.

| Atacante | Defensor | Resultado en el origen | Resultado en el destino |
| --- | --- | --- | --- |
| 5 | 3 | Vacío | 2 |
| 2 | 4 | Vacío | 2 |
| 3 | 3 | Vacío | Vacío |

Por ejemplo, un 5 azul ataca a un 3 rojo y avanza con fuerza 2. Cada equipo pierde 3 puntos. Como todos los combates conservan la igualdad de fuerza total, la victoria depende de llegar a la base.

**Contra la máquina.** La máquina controla el rojo y se activa cada 1.400 ms, incluso si el jugador no mueve. Se puede cambiar `INTERVALO_MAQUINA` en [maquina.js](src/maquina.js). Una búsqueda en anchura desde la bandera azul encuentra la ficha roja más cercana y la acerca un paso. Rodea los obstáculos, evita su propia base y combate si un rival ocupa el siguiente paso. **Nueva partida** detiene el intervalo anterior y genera otro tablero. Recargar también reinicia la partida local. No se guarda ningún resultado local.

**Online.** Quien crea la partida juega con el azul. El segundo jugador pulsa **Unirse** y controla el rojo. El tablero se activa al ocuparse la segunda plaza. Volver a la sala no supone rendirse. La partida sigue abierta y los jugadores pueden volver con su cuenta. La lista de salas y la clasificación se consultan cada cinco segundos mientras se está en el inicio.

## Organización del código

El navegador utiliza HTML, CSS y módulos de JavaScript nativo. Vite sirve los archivos durante el desarrollo y genera la carpeta estática `dist/`. Las únicas dependencias del proyecto son de desarrollo. Se usan `fetch` y `WebSocket` del navegador, sin SDK de Supabase.

| Archivo | Responsabilidad |
| --- | --- |
| [index.html](index.html) | Cabecera, ayuda y contenedor de las pantallas |
| [src/juego.js](src/juego.js) | `nuevaPartida` genera la matriz. `destinos` valida las opciones. `proponer` resuelve la jugada. `resultadoFinal` y `resumen` cuentan fichas y fuerza. |
| [src/maquina.js](src/maquina.js) | `decidir` elige la acción del rival. `iniciarMaquina` controla el intervalo. `jugarLocal` aplica una propuesta. |
| [src/config.js](src/config.js) y [vite.config.js](vite.config.js) | Configuración pública y comprobación del tipo de clave |
| [src/auth.js](src/auth.js) | Peticiones HTTP, altas, acceso, sesión y salida |
| [src/partidas.js](src/partidas.js) | Consultas y operaciones REST de partidas y clasificación |
| [src/realtime.js](src/realtime.js) | `suscribir` abre el canal, interpreta los mensajes y mantiene la conexión |
| [src/sincronizacion.js](src/sincronizacion.js) | `conectarPartida` coordina lecturas, escrituras, versiones y reconexiones |
| [src/vistas/](src/vistas/) | `app.js` controla las rutas, formularios e inicio. `partida.js` representa el estado. `tablero.js` crea los 81 botones. Los estilos y los trazos de los controles están en esta carpeta. |
| [supabase/esquema.sql](supabase/esquema.sql) | Tablas, índices, permisos, RLS, funciones y publicación Realtime |
| [tests/](tests/) y [vitest.config.js](vitest.config.js) | Pruebas y umbrales de cobertura |
| [.github/workflows/ci.yml](.github/workflows/ci.yml), [.githooks/pre-push](.githooks/pre-push) y [vercel.json](vercel.json) | Comprobación local, integración continua y despliegue |

### El tablero en memoria

Cada posición se indica mediante `[fila, columna]`, con índices de 0 a 8. La esquina superior izquierda es `[0, 0]` y se muestra como A9. La inferior izquierda es A1. La matriz usa el signo para distinguir equipos.

| Valor de una casilla | Significado |
| --- | --- |
| `0` | Libre |
| `null` | Obstáculo |
| `1` a `5` | Ficha azul |
| `-1` a `-5` | Ficha roja |

Esta es una posible fila interior durante una partida.

```js
const fila = [0, null, 0, 5, -3, 0, 0, null, 0]
```

Hay tres pares de obstáculos con simetría de giro de 180 grados. Por cada bloque en `[f, c]` se prueba otro en `[8 - f, 8 - c]`. Las filas iniciales quedan libres de bloques. Después de colocar cada par, `conectado` recorre todas las casillas accesibles desde una esquina. Si alguna casilla de terreno queda aislada, se retira el par y se prueba otro.

Los dos modos llaman a `proponer`. La función comprueba el estado, el propietario del origen y el destino. Devuelve `null` si la acción es inválida. Si es válida, prepara los dos cambios y calcula el resultado sobre una copia. En local se aplican al momento. En línea se espera a la confirmación de PostgreSQL.

### Almacenamiento en Supabase

Hay tres tablas de aplicación. Supabase Auth gestiona las cuentas en `auth.users`.

| Tabla | Identificador y relaciones | Contenido |
| --- | --- | --- |
| `perfiles` | `id` es clave primaria y referencia a `auth.users.id` | Nombre que aparece en sala y ranking |
| `partidas` | `id` UUID. `azul` y `rojo` referencian perfiles distintos | Fecha de creación, estado, versión, último par de cambios y resultado |
| `casillas` | Clave primaria compuesta por `partida_id`, `fila`, `columna`. La partida es clave foránea. | Un valor por posición, con la misma codificación que la matriz |

Las banderas se mantienen separadas del valor de las casillas. Se sortea una vez por partida la columna de la base roja (entre 1 y 7, sin esquinas) y se guarda en `partidas.base_roja`. La base roja está en `[0, base_roja]` y la azul en `[8, 8 - base_roja]`. Son visibles para ambos equipos y no cambian al recargar.

El creador genera el tablero una vez. `crear_partida` recibe la matriz y la columna roja, inserta la partida en estado `esperando`, versión 0, y guarda 81 filas en `casillas` dentro de la misma transacción. La segunda plaza empieza vacía. `unirse` actualiza la fila si aún está esperando y el solicitante es otra persona. El estado pasa a `en_curso` y la versión a 1. Dos solicitudes simultáneas compiten por una única fila. Solo una puede ocupar la plaza.

Al recuperar una partida, una sola consulta de PostgREST devuelve los metadatos, los nombres y las casillas relacionadas. La matriz se reconstruye usando los índices de cada fila, de modo que el orden de llegada de las casillas es indiferente.

### Ejemplo de una actualización parcial

Supongamos que en la fila 4 hay un 5 azul en la columna 3 y un 3 rojo en la columna 4, como en la fila del ejemplo anterior. El azul intenta avanzar hacia el rojo. Si ambos equipos conservan otras fichas, el cuerpo de la petición a `POST /rest/v1/rpc/guardar_jugada` tiene esta forma.

```js
const cuerpo = {
  p_id: partida.id,
  p_version: 12,
  p_cambios: [
    { fila: 4, columna: 3, valor: 0 },
    { fila: 4, columna: 4, valor: 2 }
  ],
  p_resultado: null
}
```

1. PostgreSQL bloquea la fila de esa partida con `FOR UPDATE`. Comprueba la participación, la versión, el estado y la propiedad de la ficha de origen.
2. Actualiza las dos filas de `casillas`. Si son inválidas o no son dos posiciones distintas, se deshace toda la operación.
3. En la fila de `partidas` guarda la versión 13, los dos cambios juntos y el resultado que ha calculado JavaScript. El resultado puede ser `null`, `azul`, `rojo` o `empate`. En los tres últimos casos se guarda `finalizada`.
4. La respuesta HTTP y el evento de Realtime contienen la nueva versión y el par de cambios. `aplicarCambios` modifica esas posiciones en una copia de la matriz local. Las otras 79 casillas no viajan por la red.

La columna `cambios` solo conserva la última jugada. La posición completa está en `casillas`. Así se puede recargar sin reconstruir un historial.

### Tiempo real y concurrencia

Se usa el [protocolo oficial de Supabase Realtime](https://supabase.com/docs/guides/realtime/protocol) en su versión JSON `1.0.0`. Cada partida tiene un tema `realtime:partida-<id>`. El cliente envía `phx_join` con el token del usuario y un filtro de eventos `UPDATE` de `public.partidas` para ese identificador. Se comprueba la respuesta `phx_reply` y, al confirmar el evento `system` la suscripción a Postgres Changes, se lee la partida. Se publica la tabla de partidas para recibir en un solo mensaje los dos efectos de un combate.

- Cada 20 segundos se envía un `heartbeat` al tema `phoenix`. Al cambiar el token se envía `access_token`. Si se pierde la conexión o no se confirma el latido, se vuelve a abrir el canal tras dos segundos y se recupera el estado persistido.
- Si llega la versión siguiente, se aplica una vez. Si llegan versiones anteriores o el eco de una jugada ya confirmada por HTTP, se ignoran.
- Cuando falta una versión, hay datos incorrectos o entra el segundo jugador, se vuelve a leer la partida. Una respuesta antigua no puede sustituir una posición más reciente.
- Si ambos envían la versión 12, la primera jugada aceptada crea la versión 13. La segunda recibe HTTP 409. Su cliente recupera la posición y el usuario puede decidir su siguiente movimiento. Nunca se reenvía a ciegas una acción antigua.
- Cada partida tiene su propio bloqueo, filtro y versión. No hay turnos entre los usuarios ni un bloqueo global para el resto de la clase.

### Ranking

`ranking` cuenta las partidas online finalizadas por cada color y las relaciona con los perfiles. Ordena por victorias descendentes y desempata por nombre e identificador. Cada usuario aparece con su posición, ganadas, perdidas y empatadas. Como una partida tiene una sola fila y queda cerrada al terminar, mostrar el resultado desde dos navegadores no incrementa dos veces la clasificación.

## Configurar Supabase desde cero

1. Crea un proyecto de Supabase o usa uno destinado al juego. Si compartes el proyecto con otras aplicaciones, revisa antes las tablas, las funciones y los disparadores de `auth.users`. Las cuentas de Auth y los correos únicos se comparten entre todas ellas.
2. En **SQL Editor**, ejecuta una sola vez [esquema.sql](supabase/esquema.sql) completo. Está pensado para instalar el juego desde cero. Si ya están creadas las tablas de Matriz, no lo vuelvas a ejecutar.
3. En **Authentication**, activa el proveedor de correo y contraseña. Si se exige confirmar el correo, configura la URL del sitio y las redirecciones válidas de desarrollo y producción. Los usuarios deberán poder recibir el mensaje antes de jugar. Para la demostración conviene tener las cuentas preparadas.
4. Comprueba que la Data API expone `public` y que `partidas` aparece en la publicación `supabase_realtime`. El script la añade. Deja `matriz_privado` fuera de los esquemas expuestos.
5. Copia la URL HTTPS del proyecto y la clave pública desde el panel de Supabase. Si todavía no hay archivo local, ejecuta `cp .env.example .env.local`. Completa las variables y reinicia Vite.

| Variable | Dónde se configura | Uso |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env.local` y entorno Production de Vercel | URL pública del proyecto, sin añadir rutas de API |
| `VITE_SUPABASE_KEY` | Los mismos sitios | Clave pública `publishable` o antigua `anon` |
| `VERCEL_TOKEN` | Secretos de GitHub Actions | Autorización privada de despliegue |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Secretos de GitHub Actions | Equipo y proyecto de destino |

Las variables con prefijo `VITE_` son visibles al descargar el JavaScript. **Nunca uses una clave secreta, `service_role`, contraseña de base de datos o token de despliegue en el cliente.** La clave pública identifica el proyecto. El token de sesión identifica al jugador. La autorización se aplica en PostgreSQL. Git ignora `.env.local`, los demás archivos de entorno con valores, `.vercel/`, `dist/`, `node_modules/` y `coverage/`. La plantilla se mantiene sin valores.

### Acceso y permisos

El acceso rápido admite un alias inventado como `123@123.123`. Se crea un usuario de Supabase con dirección interna aleatoria de dominio reservado y contraseña aleatoria. Requiere confirmación automática de correo en el proyecto. El alias se guarda en los metadatos, no identifica a una cuenta ni permite recuperarla. Al cerrar sesión o borrar los datos del navegador se pierde el acceso al perfil, que permanece en el ranking. Para volver desde otro dispositivo usa una cuenta permanente.

- El alta llama a `/auth/v1/signup`. Envía el nombre y la marca `matriz` en los datos de registro. Un disparador crea el perfil para las altas marcadas. Esa marca sirve para distinguir altas, sin conceder privilegios. Si el correo ya está registrado en otra aplicación del mismo proyecto, inicia sesión con la contraseña existente. Si falta el perfil, elige un nombre de jugador. La operación `crear_perfil_matriz` usa el identificador de sesión y solo inserta el perfil si todavía no existe. No modifica la cuenta ni los datos de otras aplicaciones.
- El acceso usa `/auth/v1/token?grant_type=password`. La contraseña solo se envía al servicio de autenticación. En `localStorage` quedan los tokens de acceso y renovación y la fecha de caducidad. Al recargar se verifica la identidad con `/auth/v1/user`.
- Cuando queda un minuto o menos de validez, las peticiones y el WebSocket comparten una renovación mediante `grant_type=refresh_token`. Si se rechaza la sesión, se limpia la copia local y se vuelve al acceso. Al salir se solicita el cierre de esa sesión con `/auth/v1/logout?scope=local`.
- Las tres tablas usan [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security). Los usuarios autenticados pueden leer los nombres y las salas en espera. Solo los participantes leen las casillas y sus partidas en curso o terminadas. El acceso anónimo no permite consultar las tablas ni ejecutar las operaciones del juego.
- Se revoca la escritura directa en las tablas. Las funciones públicas son las entradas REST. Las funciones con permisos elevados se limitan al esquema privado, fijan la ruta de búsqueda y comprueban la identidad para las operaciones de juego. El ranking devuelve los totales sin exponer partidas privadas.

**Límite de seguridad del proyecto.** La asignatura exige que el navegador valide los movimientos y calcule los combates y el resultado. Una persona que manipule las peticiones de su propia partida podría falsear valores o declarar un resultado incorrecto. RLS, la propiedad del origen y la versión reducen los accesos indebidos y los conflictos, pero no demuestran que un combate sea legal. Para un juego competitivo en producción sería recomendable repetir la validación en un servidor de confianza antes de guardar cada jugada. También hay que evitar insertar HTML de terceros, porque un script malicioso ejecutado en el mismo sitio podría leer la sesión.

## Pruebas y cobertura

| Comando | Qué hace |
| --- | --- |
| `npm test` | Ejecuta todas las pruebas de Vitest una vez |
| `npm run coverage` | Ejecuta las pruebas con V8, exige los umbrales y escribe el informe HTML |
| `npm run informe` | Abre el informe generado. También puedes abrir `coverage/index.html` directamente. |
| `npm run build` | Construye la aplicación estática en `dist/` |
| `npm run preview` | Sirve la última compilación local |
| `npm run check` | Ejecuta la cobertura y, si pasa, la compilación |

Las pruebas controlan la aleatoriedad y los temporizadores. Las que acceden a la red simulan `fetch` y `WebSocket`. Se pueden ejecutar sin cuenta ni conexión a Supabase. Los umbrales de líneas, funciones, ramas y sentencias son del 100 % **en cada módulo**. Solo se excluyen las vistas y la configuración de los archivos fuente. El informe de Vitest mide JavaScript. El SQL y el funcionamiento entre navegadores se comprueban por separado.

En la ejecución de entrega pasaron **74 pruebas de 6 archivos**. La cobertura fue del 100 % en sentencias (330/330), ramas (237/237), funciones (69/69) y líneas (275/275). Para actualizar las capturas, ejecuta `npm run coverage`, captura la terminal y abre el informe con `npm run informe`.

[Captura de la terminal](docs/tests.png) · [Captura del informe de cobertura](docs/cobertura.png)

## Publicar con GitHub Actions

El repositorio incluye [el flujo de Actions](.github/workflows/ci.yml). Se ejecuta en cada envío de cambios y cada pull request. El trabajo `pruebas` obtiene el código, prepara Node 24, instala con `npm ci` y ejecuta `npm run check`. Cuando se habilita el despliegue por Actions, el trabajo `produccion` publica en Vercel tras superar las comprobaciones en un envío a `main`.

### Vercel

1. Crea un repositorio vacío en GitHub. Habilita GitHub Actions. Usa `main` como rama principal. Conserva `package-lock.json` y la carpeta `.github`.
2. En Vercel crea o vincula un proyecto **sin conectarlo directamente a Git**. Puedes usar `npx vercel@69.2.0 link` en la carpeta local. La vinculación guarda los identificadores `orgId` y `projectId` en `.vercel/project.json`. Si el proyecto ya tenía una integración Git, desconéctala. [vercel.json](vercel.json) también establece `git.deploymentEnabled` en `false`.
3. Configura las dos variables públicas de Supabase en el entorno **Production** de Vercel. El comando de instalación es `npm ci`, el de compilación es `npm run build` y la salida es `dist`.
4. Crea un token de Vercel para el equipo correspondiente. En GitHub entra en **Settings → Secrets and variables → Actions** y guarda `VERCEL_TOKEN`, `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID`. Si usas secretos del entorno `production`, limita ese entorno a `main`.
5. Para activar el despliegue en Vercel desde Actions, crea la variable de Actions `DESTINO` con valor `vercel`. Si el repositorio local aún no tiene remoto, sustituye la dirección en el siguiente comando por la de tu repositorio vacío y envía la rama.

```bash
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

6. Después de la primera ejecución, configura una regla de protección de `main` que exija la comprobación `pruebas` antes de fusionar cambios. Revisa que no haya otro flujo de publicación, webhook o despliegue directo desde Git que se salte este proceso.
7. Comprueba en Actions que terminan `pruebas` y `produccion`. El segundo descarga la configuración de producción con `vercel pull`, construye el mismo commit con `vercel build --prod` y publica la salida verificada con `vercel deploy --prebuilt --prod`. La URL aparece en el registro del despliegue. Añádela a las URL de Auth si utilizas confirmación por correo.

El hook local se activa por cada clon con `npm run hooks`. Ejecuta `npm run check` antes de subir cambios. Aunque alguien omita el hook, la comprobación remota sigue ejecutándose. Para mantener este proceso, reserva el despliegue de producción al flujo de Actions y limita los permisos de publicación manual en Vercel.

Referencias de despliegue en la [guía de CI/CD externa de Vercel](https://vercel.com/docs/git/external-pipelines) y la [configuración de integración Git](https://vercel.com/docs/project-configuration/git-configuration).

## Guion para la demostración

1. Abre dos navegadores o perfiles independientes. Dos pestañas del mismo perfil comparten la sesión. Registra dos cuentas, cierra sesión y vuelve a entrar.
2. Crea una partida con la primera cuenta. Busca su nombre desde la segunda y pulsa **Unirse**. Comprueba que los obstáculos coinciden y que cada jugador solo selecciona su color.
3. Mueve las fichas a la vez. Ante un conflicto de versión comprueba que las dos pantallas convergen. Recarga una de ellas y verifica que mantiene las posiciones y la fuerza.
4. Acerca un 5 a un 3 y combate. Comprueba que el 5 avanza con valor 2. Prueba también dos fichas iguales.
5. Abre otra partida con otros dos usuarios. Verifica que los cambios no pasan de una sala a la otra. Termina una partida y vuelve a la sala para comprobar el ranking.
6. Inicia una partida contra la máquina y pulsa **Nueva partida**. Comprueba que se recuperan las cinco fichas por equipo y que la clasificación online no cambia.

Con el tablero de 9 × 9 se comprobó en Supabase que ambas pantallas coincidían, que se podía conquistar la base y que el ranking y el resultado sobrevivían a la recarga. En la versión anterior se usaron cuatro cuentas temporales en dos salas de Supabase. Se comprobó un conflicto HTTP 409, una reconexión del WebSocket, la recuperación al recargar, la renovación de sesión, una victoria roja y un empate. El ranking registró ambos resultados una única vez. Al terminar se retiraron las cuentas y partidas de prueba.
