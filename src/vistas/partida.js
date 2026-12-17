import { porTiempo, color, nuevaPartida, proponer, resumen } from '../juego.js'
import { iniciarMaquina, jugarLocal } from '../maquina.js'
import { conectarPartida } from '../sincronizacion.js'
import { crearTablero } from './tablero.js'
import { icono } from './iconos.js'

const INTERVALO_MOVIMIENTO_MS = 150

const direcciones = {
  w: [-1, 0], arrowup: [-1, 0],
  s: [1, 0], arrowdown: [1, 0],
  a: [0, -1], arrowleft: [0, -1],
  d: [0, 1], arrowright: [0, 1]
}

function panel(bando, maquina) {
  return `<section class="jugador ${bando}">
    <div class="identidad">
      <span class="avatar">${icono(maquina ? 'robot' : 'persona')}</span>
      <div><h2></h2><small>Jugador ${bando}</small></div>
    </div>
    <div class="datos">
      <span>${icono('fichas')} Fichas <b></b></span>
      <span>${icono('fuerza')} Fuerza <b></b></span>
    </div>
  </section>`
}

function ejes(texto) {
  return texto.map(valor => '<span>' + valor + '</span>').join('')
}

export function mostrarPartida(pagina, usuario, id) {
  const local = !id
  const titulo = local ? 'Contra la máquina' : 'Partida online'
  pagina.innerHTML = `<div class="juego">
    <div class="campo">
      <div class="filas" aria-hidden="true">${ejes([9,8,7,6,5,4,3,2,1])}</div>
      <div class="tablero" aria-label="Tablero de juego"></div>
      <div class="columnas" aria-hidden="true">${ejes([...'ABCDEFGHI'])}</div>
    </div>
    <aside>
      <div class="titulo">
        <span class="estado" role="status"></span>
        <h1>${titulo}</h1>
      </div>
      <div class="jugadores">
        ${panel('azul', false)}
        <div class="versus" aria-hidden="true">VS</div>
        ${panel('rojo', local)}
      </div>
      <div class="consejo">${icono('cursor')}<span aria-live="polite"></span></div>
      <div class="acciones">
        ${local ? '<button class="boton principal" id="nueva">' + icono('reiniciar') + 'Nueva partida</button>' : ''}
        <a class="boton secundario" href="#inicio">${icono('inicio')}Volver al inicio</a>
      </div>
    </aside>
  </div>`

  const estado = pagina.querySelector('.estado')
  const consejo = pagina.querySelector('.consejo span')
  const pintar = crearTablero(pagina.querySelector('.tablero'), elegir)
  let partida, seleccion, conexion, parar
  let jugador = 'azul'
  let aviso = ''
  let destinoPendiente = null
  let siguienteMovimiento = 0

  let vence = Infinity
  function actualizarReloj() {
    if (partida?.estado !== 'en_curso') return
    const segundos = Math.max(0, Math.ceil((vence - Date.now()) / 1000))
    estado.textContent = segundos >= 60 ? '01:00' : '00:' + String(segundos).padStart(2, '0')
    if (!segundos && local) {
      mostrar({ ...partida, estado: 'finalizada', resultado: porTiempo(partida.tablero), porTiempo: true })
    }
  }

  function mostrar(nueva) {
    partida = nueva
    if (!local && partida.vence) vence = Date.parse(partida.vence)
    if (!local) jugador = usuario.id === partida.azul ? 'azul' : 'rojo'
    // La selección avanza si la ficha propia sobrevive en el destino confirmado.
    if (destinoPendiente) {
      const [f, c] = destinoPendiente
      if (color(partida.tablero[f][c]) === jugador) seleccion = destinoPendiente
    }
    if (partida.estado === 'finalizada') seleccion = null
    if (seleccion && color(partida.tablero[seleccion[0]][seleccion[1]]) !== jugador) seleccion = null
    for (const bando of ['azul', 'rojo']) {
      const tarjeta = pagina.querySelector('.jugador.' + bando)
      const nombre = local ? (bando === 'azul' ? usuario?.nombre || 'Tú' : 'Máquina')
        : partida['nombre_' + bando]?.nombre || 'Sin rival'
      tarjeta.querySelector('h2').textContent = nombre
      const { fichas, fuerza } = resumen(partida.tablero, bando)
      const cifras = tarjeta.querySelectorAll('b')
      cifras[0].textContent = fichas
      cifras[1].textContent = fuerza
      tarjeta.querySelector('small').textContent = 'Jugador ' + bando + (!local && jugador === bando ? ' · Tú' : '')
    }
    pintar(partida, jugador, seleccion)
    const espera = partida.estado === 'esperando'
    const final = partida.estado === 'finalizada'
    estado.textContent = espera ? 'Esperando rival' : final ? 'Finalizada' : 'En curso'
    estado.classList.toggle('inactiva', espera || final)
    let texto = 'Captura la bandera, elimina al rival o acaba con más fuerza.'
    texto += ' Selecciona una ficha y usa WASD, flechas o clic.'
    if (seleccion) texto = 'Usa WASD, las flechas o una casilla marcada para mover o combatir.'
    if (espera) texto = 'El tablero se activará cuando se una otro jugador.'
    if (final) {
      parar?.()
      texto = partida.resultado === jugador ? '¡Has ganado!' : 'Has perdido'
      if (partida.resultado === 'empate') texto = '¡Empate!'
    }
    if (final && (partida.porTiempo || partida.cambios?.length === 0)) texto += ' Tiempo agotado.'
    consejo.closest('.consejo').classList.toggle('resultado', final)
    consejo.textContent = final ? texto : aviso || texto
    actualizarReloj()
  }

  function elegir(posicion) {
    if (partida?.estado !== 'en_curso' || destinoPendiente) return
    const [f, c] = posicion
    if (color(partida.tablero[f][c]) === jugador) {
      seleccion = seleccion?.[0] === f && seleccion[1] === c ? null : posicion
      mostrar(partida)
    } else if (seleccion) mover(posicion)
  }

  async function mover(posicion) {
    const ahora = performance.now()
    if (Date.now() >= vence || ahora < siguienteMovimiento) return
    const jugada = proponer(partida, jugador, seleccion, posicion)
    if (!jugada) return
    siguienteMovimiento = ahora + INTERVALO_MOVIMIENTO_MS
    destinoPendiente = posicion
    try {
      if (local) mostrar(jugarLocal(partida, jugada))
      else await conexion.enviar(jugada)
    } finally {
      destinoPendiente = null
    }
  }

  function pulsarTecla(evento) {
    if (!seleccion || evento.ctrlKey || evento.altKey || evento.metaKey || evento.isComposing) return
    if (evento.target.closest('input, textarea, select, [contenteditable], dialog')) return
    const paso = direcciones[evento.key.toLowerCase()]
    if (!paso) return
    evento.preventDefault()
    if (evento.repeat || destinoPendiente) return
    mover([seleccion[0] + paso[0], seleccion[1] + paso[1]])
  }

  function comenzar() {
    parar?.()
    seleccion = null
    siguienteMovimiento = 0
    vence = Date.now() + 60000
    mostrar(nuevaPartida())
    parar = iniciarMaquina(() => partida, nueva => {
      if (Date.now() >= vence) actualizarReloj()
      else mostrar(nueva)
    })
  }

  if (local) {
    pagina.querySelector('#nueva').onclick = comenzar
    comenzar()
  } else {
    estado.textContent = 'Conectando'
    conexion = conectarPartida(id, usuario.id, mostrar, mensaje => {
      aviso = mensaje
      consejo.textContent = mensaje
      if (partida) mostrar(partida)
    })
  }
  const reloj = setInterval(actualizarReloj, 100)
  document.addEventListener('keydown', pulsarTecla)
  return () => {
    clearInterval(reloj)
    document.removeEventListener('keydown', pulsarTecla)
    parar?.()
    conexion?.cerrar()
  }
}
