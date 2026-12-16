import { aplicarCambios } from './juego.js'
import { casillaValida, guardarJugada, recuperarPartida } from './partidas.js'
import { suscribir } from './realtime.js'

export function conectarPartida(id, usuario, mostrar, avisar) {
  let actual
  let conectado = false
  let cerrado = false
  let enviando = false
  let lectura = 0
  let reintento

  // Si llegan dos lecturas en orden inverso solo interesa la última.
  async function recargar(mensaje = '') {
    const solicitud = ++lectura
    clearTimeout(reintento)
    try {
      const datos = await recuperarPartida(id, usuario)
      if (cerrado || solicitud !== lectura || datos.version < actual?.version) return
      actual = datos
      avisar(mensaje)
      mostrar(actual)
    } catch (error) {
      if (cerrado || solicitud !== lectura) return
      avisar(error.message)
      if (error.status === 0 || error.status >= 500) reintento = setTimeout(recargar, 2500)
    }
  }

  // La respuesta REST y el evento del WebSocket pueden llegar en cualquier orden.
  function recibir(datos) {
    if (cerrado || !conectado) return
    if (!actual || datos?.id !== id || !Number.isInteger(datos.version)) return recargar()
    if (datos.version <= actual.version) return
    const { cambios } = datos
    if (datos.version !== actual.version + 1 || datos.rojo !== actual.rojo ||
        !Array.isArray(cambios) || cambios.length !== 2 ||
        !cambios.every(c => c && casillaValida(c.fila, c.columna, c.valor))) {
      return recargar()
    }
    const tablero = aplicarCambios(actual.tablero, cambios)
    actual = { ...actual, ...datos, tablero }
    avisar('')
    mostrar(actual)
  }

  const cancelar = suscribir(id, () => {
    conectado = true
    recargar()
  }, recibir, () => {
    conectado = false
    lectura++
    clearTimeout(reintento)
    avisar('Conexión interrumpida. Reconectando…')
  })

  async function enviar(jugada) {
    if (!conectado || enviando || actual?.estado !== 'en_curso') return
    enviando = true
    try {
      const datos = await guardarJugada(actual, jugada)
      recibir(datos)
    } catch (error) {
      // Un fallo de red puede ocurrir también después de confirmar el UPDATE.
      // Releer es seguro. Repetir la jugada podría duplicarla.
      if (!cerrado && conectado) await recargar(error.message)
    } finally {
      enviando = false
    }
  }

  function cerrar() {
    cerrado = true
    clearTimeout(reintento)
    cancelar()
  }

  return { enviar, cerrar }
}
