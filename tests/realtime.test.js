import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { token } from '../src/auth.js'
import { suscribir } from '../src/realtime.js'

vi.mock('../src/config.js', () => ({ url: 'https://prueba.invalid', clave: 'publica' }))
vi.mock('../src/auth.js', () => ({ token: vi.fn() }))

const tema = 'realtime:partida-a'
const conexiones = []
const listo = vi.fn()
const recibir = vi.fn()
const desconectado = vi.fn()
let cancelar, ws

class SocketSimulado {
  static OPEN = 1
  readyState = 0
  enviados = []

  constructor(url) {
    this.url = url
    conexiones.push(this)
  }

  abrir() {
    this.readyState = 1
    return this.onopen()
  }

  send(texto) {
    this.enviados.push(JSON.parse(texto))
  }

  mensaje(event, payload, ref = null, topic = tema) {
    this.onmessage({ data: JSON.stringify({ event, payload, ref, topic }) })
  }

  confirmar() {
    this.mensaje('phx_reply', { status: 'ok', response: { postgres_changes: [{ id: 8 }] } }, '1')
    this.mensaje('system', { extension: 'postgres_changes', status: 'ok' })
  }

  close() {
    if (this.readyState === 3) return
    this.readyState = 3
    this.onclose()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  token.mockResolvedValue('acceso')
  vi.stubGlobal('WebSocket', SocketSimulado)
  conexiones.length = 0
  cancelar = suscribir('a', listo, recibir, desconectado)
  ws = conexiones[0]
})

afterEach(() => {
  cancelar()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('abre el canal Phoenix con JWT y limita los cambios a una partida', async () => {
  expect(ws.url).toBe('wss://prueba.invalid/realtime/v1/websocket?apikey=publica&vsn=1.0.0')
  await ws.abrir()
  expect(ws.enviados).toEqual([{
    topic: tema, event: 'phx_join', ref: '1', join_ref: '1',
    payload: {
      access_token: 'acceso',
      config: {
        broadcast: { ack: false, self: false },
        presence: { enabled: false },
        postgres_changes: [{ event: 'UPDATE', schema: 'public', table: 'partidas', filter: 'id=eq.a' }],
        private: false
      }
    }
  }])
  ws.mensaje('system', { status: 'ok', extension: 'system' })
  expect(listo).not.toHaveBeenCalled()
  ws.confirmar()
  expect(listo).toHaveBeenCalledOnce()

  const record = { id: 'a', version: 3, cambios: [{ fila: 0, columna: 1, valor: 0 }] }
  const payload = { ids: [8], data: { record } }
  ws.mensaje('postgres_changes', payload, null, 'realtime:partida-b')
  ws.mensaje('postgres_changes', { ids: [8], data: { record: { id: 'b' } } })
  ws.mensaje('postgres_changes', payload)
  expect(recibir).toHaveBeenCalledExactlyOnceWith(record)
})

it('mantiene el canal con latidos y envía el JWT solo cuando cambia', async () => {
  await ws.abrir()
  ws.confirmar()
  token.mockResolvedValue('renovado')
  await vi.advanceTimersByTimeAsync(20000)
  expect(ws.enviados.slice(1)).toEqual([
    { event: 'heartbeat', topic: 'phoenix', payload: {}, ref: '2', join_ref: null },
    { event: 'access_token', topic: tema, payload: { access_token: 'renovado' }, ref: '3', join_ref: '1' }
  ])
  ws.mensaje('phx_reply', { status: 'ok' }, '2', 'phoenix')
  ws.mensaje('phx_reply', { status: 'ok' }, '3')
  await vi.advanceTimersByTimeAsync(20000)
  expect(ws.enviados).toHaveLength(4)
  expect(ws.enviados[3].event).toBe('heartbeat')
  expect(desconectado).not.toHaveBeenCalled()
})

it('rechaza respuestas a otro latido y vuelve a suscribirse tras dos segundos', async () => {
  await ws.abrir()
  ws.confirmar()
  await vi.advanceTimersByTimeAsync(20000)
  ws.mensaje('phx_reply', { status: 'ok' }, '1', 'phoenix')
  await vi.advanceTimersByTimeAsync(21999)
  expect(desconectado).toHaveBeenCalledOnce()
  expect(conexiones).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(conexiones).toHaveLength(2)
  const nueva = conexiones[1]
  await nueva.abrir()
  nueva.confirmar()
  expect(nueva.enviados[0]).toEqual(ws.enviados[0])
  expect(listo).toHaveBeenCalledTimes(2)
})

it.each([
  ['phx_error', {}], ['phx_close', {}], ['phx_reply', { status: 'error' }],
  ['system', { status: 'timeout' }],
  ['postgres_changes', { ids: [9], data: { record: { id: 'a' } } }],
  ['postgres_changes', { ids: [8], data: { errors: ['Cambio incompleto'] } }]
])('corta el canal al recibir %s con %j', async (evento, payload) => {
  await ws.abrir()
  ws.confirmar()
  ws.mensaje(evento, payload)
  expect(desconectado).toHaveBeenCalledOnce()
  expect(recibir).not.toHaveBeenCalled()
})

it('cierra una conexión sin confirmación y cancela el reintento al salir', async () => {
  await ws.abrir()
  await vi.advanceTimersByTimeAsync(20000)
  expect(desconectado).toHaveBeenCalledOnce()
  cancelar()
  await vi.advanceTimersByTimeAsync(30000)
  expect(conexiones).toHaveLength(1)
})

it('se recupera de un mensaje ilegible y de un error del transporte', async () => {
  await ws.abrir()
  ws.onmessage({ data: '{' })
  await vi.advanceTimersByTimeAsync(2000)
  conexiones[1].onerror()
  expect(desconectado).toHaveBeenCalledTimes(2)
  expect(recibir).not.toHaveBeenCalled()
})

it('no envía la suscripción si se abandona la página mientras se lee la sesión', async () => {
  const apertura = ws.abrir()
  cancelar()
  await apertura
  expect(ws.enviados).toEqual([])
  expect(desconectado).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

it('no abre el canal sin sesión ni lo mantiene si falla la renovación', async () => {
  token.mockRejectedValueOnce(new Error('Sin sesión'))
  await ws.abrir()
  expect(ws.enviados).toEqual([])
  expect(desconectado).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(2000)
  await conexiones[1].abrir()
  conexiones[1].confirmar()
  token.mockRejectedValueOnce(new Error('Sesión caducada'))
  await vi.advanceTimersByTimeAsync(20000)
  expect(desconectado).toHaveBeenCalledTimes(2)
})

it('descarta el nuevo token si se cierra durante la renovación', async () => {
  await ws.abrir()
  ws.confirmar()
  token.mockResolvedValue('renovado')
  vi.advanceTimersByTime(20000)
  cancelar()
  await vi.advanceTimersByTimeAsync(0)
  expect(ws.enviados.map(mensaje => mensaje.event)).toEqual(['phx_join', 'heartbeat'])
  expect(desconectado).not.toHaveBeenCalled()
})
