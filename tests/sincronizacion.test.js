import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { recuperarPartida, guardarJugada } from '../src/partidas.js'
import { suscribir } from '../src/realtime.js'
import { conectarPartida } from '../src/sincronizacion.js'
import { nuevaPartida } from '../src/juego.js'

vi.mock('../src/realtime.js', () => ({ suscribir: vi.fn() }))
vi.mock('../src/partidas.js', async importar => ({
  ...await importar(), recuperarPartida: vi.fn(), guardarJugada: vi.fn()
}))

const inicial = { ...nuevaPartida(() => 0), id: 'sala', version: 1, azul: 'a', rojo: 'b' }
const cambios = [{ fila: 7, columna: 8, valor: 0 }, { fila: 7, columna: 7, valor: 1 }]
const avance = { id: 'sala', version: 2, cambios, rojo: 'b', estado: 'en_curso' }
const mostrar = vi.fn()
const avisar = vi.fn()
const cancelar = vi.fn()
let juego, listo, recibir, caida

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  recuperarPartida.mockResolvedValue(inicial)
  suscribir.mockReturnValue(cancelar)
  juego = conectarPartida('sala', 'a', mostrar, avisar)
  const llamada = suscribir.mock.calls[0]
  listo = llamada[1]
  recibir = llamada[2]
  caida = llamada[3]
})
afterEach(() => vi.useRealTimers())

async function conectar() {
  listo()
  await vi.advanceTimersByTimeAsync(0)
}

it('recupera la posición al quedar suscrito, al unirse el rival y tras una desconexión', async () => {
  recuperarPartida.mockResolvedValueOnce({ ...inicial, estado: 'esperando', version: 0, rojo: null })
  await conectar()
  await juego.enviar({ cambios })
  expect(guardarJugada).not.toHaveBeenCalled()
  await recibir(inicial)
  expect(mostrar).toHaveBeenLastCalledWith(inicial)
  caida()
  expect(avisar).toHaveBeenCalledWith(expect.stringContaining('Reconectando'))
  recibir(avance)
  await juego.enviar({ cambios })
  expect(guardarJugada).not.toHaveBeenCalled()
  recuperarPartida.mockResolvedValueOnce({ ...inicial, version: 5 })
  await conectar()
  expect(mostrar.mock.lastCall[0].version).toBe(5)
  juego.cerrar()
  expect(cancelar).toHaveBeenCalledOnce()
})

it('un doble clic y el eco de Realtime no duplican el movimiento', async () => {
  await conectar()
  guardarJugada.mockResolvedValue(avance)
  const envio = juego.enviar({ cambios })
  await juego.enviar({ cambios })
  recibir(avance)
  await envio
  recibir(inicial)
  expect(guardarJugada).toHaveBeenCalledOnce()
  expect(mostrar).toHaveBeenCalledTimes(2)
  expect(mostrar.mock.lastCall[0].tablero[7].slice(6, 9)).toEqual([2, 1, 0])
  expect(recuperarPartida).toHaveBeenCalledOnce()
})

it('muestra el resultado una vez y bloquea escrituras al terminar', async () => {
  await conectar()
  const fin = { ...avance, resultado: 'empate', estado: 'finalizada' }
  guardarJugada.mockResolvedValue(fin)
  await juego.enviar({ cambios, resultado: 'empate' })
  recibir(fin)
  await juego.enviar({ cambios })
  expect(mostrar).toHaveBeenCalledTimes(2)
  expect(mostrar.mock.lastCall[0].resultado).toBe('empate')
  expect(guardarJugada).toHaveBeenCalledOnce()
})

it('tras un conflicto lee el estado ganador, sin reenviar la operación rechazada', async () => {
  await conectar()
  guardarJugada.mockRejectedValue(Object.assign(new Error('Versión antigua'), { status: 409 }))
  recuperarPartida.mockResolvedValue({ ...inicial, version: 2 })
  await juego.enviar({ cambios })
  expect(avisar).toHaveBeenLastCalledWith('Versión antigua')
  expect(mostrar.mock.lastCall[0].version).toBe(2)
  expect(guardarJugada).toHaveBeenCalledOnce()
})

it('pide otra lectura ante saltos de versión y datos incorrectos', async () => {
  await conectar()
  for (const mensaje of [null, { ...avance, version: '2' }, { ...avance, version: 3 },
    { ...avance, cambios: null }, { ...avance, cambios: [] }, { ...avance, cambios: [null, null] },
    { ...avance, cambios: [cambios[0], { fila: 13 }] }]) {
    await recibir(mensaje)
    expect(mostrar).toHaveBeenLastCalledWith(inicial)
  }
  expect(recuperarPartida).toHaveBeenCalledTimes(8)
})

it('descarta lecturas que llegan tarde o retroceden respecto a un evento', async () => {
  const pendiente = Promise.withResolvers()
  recuperarPartida.mockReturnValueOnce(pendiente.promise)
  listo()
  await recibir(avance)
  pendiente.resolve({ ...inicial, version: 0 })
  await vi.advanceTimersByTimeAsync(0)
  expect(mostrar).toHaveBeenCalledOnce()
  recibir(avance)
  await recibir({ ...avance, version: 4 })
  expect(mostrar.mock.lastCall[0].version).toBe(2)
})

it('reintenta fallos de red y servidor, detiene reintentos ante un error de acceso', async () => {
  for (const status of [0, 502, 403]) recuperarPartida.mockRejectedValueOnce({ status, message: 'Error ' + status })
  await conectar()
  await vi.advanceTimersByTimeAsync(9000)
  expect(recuperarPartida).toHaveBeenCalledTimes(3)
  expect(avisar).toHaveBeenLastCalledWith('Error 403')
})

it('ignora errores y respuestas tras salir o perder la conexión', async () => {
  await conectar()
  const envio = Promise.withResolvers()
  guardarJugada.mockReturnValue(envio.promise)
  const fin = juego.enviar({ cambios })
  recuperarPartida.mockRejectedValueOnce(new Error('Retraso'))
  listo()
  caida()
  envio.reject(new Error('Desconectado'))
  await fin
  await conectar()
  guardarJugada.mockRejectedValue(new Error('Cerrado'))
  const ultimo = juego.enviar({ cambios })
  listo()
  juego.cerrar()
  recibir(avance)
  await ultimo
  expect(mostrar).toHaveBeenCalledTimes(2)
  expect(avisar).toHaveBeenCalledTimes(3)
})

it('salir antes de una lectura fallida no deja reintentos pendientes', async () => {
  recuperarPartida.mockRejectedValue({ status: 0, message: 'Sin conexión' })
  listo()
  juego.cerrar()
  await vi.advanceTimersByTimeAsync(3000)
  expect(avisar).not.toHaveBeenCalled()
  expect(recuperarPartida).toHaveBeenCalledOnce()
})
