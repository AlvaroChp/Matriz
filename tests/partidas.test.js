import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { crearPerfil, consultarInicio, crearPartida, guardarJugada, recuperarPartida, unirse } from '../src/partidas.js'
import { proponer, nuevaPartida } from '../src/juego.js'

vi.mock('../src/config.js', () => ({ url: 'https://prueba.invalid', clave: 'anon' }))

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const sesion = { access_token: 'azul', refresh_token: 'prueba', expires_at: 4102444800 }
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(sesion) })
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function responder(datos) {
  fetch.mockResolvedValueOnce(Response.json(datos))
}

it('envía una sola matriz al crear la partida y solo el id al unirse', async () => {
  responder('abc')
  expect(await crearPartida()).toBe('abc')
  const [ruta, peticion] = fetch.mock.calls[0]
  expect(ruta).toMatch(/rest\/v1\/rpc\/crear_partida$/)
  expect(JSON.parse(peticion.body)).toEqual({ p_tablero: nuevaPartida().tablero, p_base_roja: 1 })
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  await unirse('abc')
  expect(fetch.mock.calls[1][0]).toMatch(/rpc\/unirse$/)
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ p_id: 'abc' })
  responder({})
  await expect(crearPartida()).rejects.toThrow('identificador')
})

it('propaga el conflicto si alguien ocupa la plaza antes', async () => {
  fetch.mockResolvedValueOnce(Response.json({}, { status: 409 }))
  await expect(unirse('abc')).rejects.toMatchObject({ status: 409 })
})

it('pide solo partidas abiertas y el ranking conjuntamente', async () => {
  const partidas = [{ id: 'abc', estado: 'esperando' }]
  const ranking = [{ id: 'x', nombre: 'Alba', ganadas: 1, perdidas: 0, empatadas: 1 }]
  responder(partidas)
  responder(ranking)
  expect(await consultarInicio()).toEqual({ partidas, ranking })
  expect(fetch.mock.calls[0][0]).toContain('estado=neq.finalizada')
  expect(fetch.mock.calls[1][0]).toMatch(/rpc\/ranking$/)
  responder([])
  responder({})
  await expect(consultarInicio()).rejects.toThrow('sala')
  responder('no es una lista')
  responder([])
  await expect(consultarInicio()).rejects.toThrow('sala')
})

const partida = { id: 'abc', base_roja: 1, azul: 'x', rojo: 'y', version: 3, estado: 'en_curso' }
const tablero = nuevaPartida(() => 0).tablero
const casillas = tablero.flatMap((linea, fila) => linea.map((valor, columna) => ({ fila, columna, valor })))

it('recupera en una consulta coherente aunque las casillas lleguen desordenadas', async () => {
  responder([{ ...partida, casillas: casillas.slice().reverse() }])
  expect(await recuperarPartida('abc', 'y')).toEqual({ ...partida, tablero })
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0][0]).toContain('partidas?id=eq.abc')
})

it('rechaza partidas ajenas, inexistentes y tableros dañados', async () => {
  for (const filas of [[], [{ ...partida, azul: 'otro' }]]) {
    responder(filas)
    await expect(recuperarPartida('abc', 'x')).rejects.toThrow('participas')
  }
  for (const base_roja of [null, 0, 8]) {
    responder([{ ...partida, base_roja, casillas }])
    await expect(recuperarPartida('abc', 'x')).rejects.toThrow('base')
  }
  responder([{ ...partida, casillas: [] }])
  await expect(recuperarPartida('abc', 'x')).rejects.toThrow('incompleto')
  for (const cambio of [
    casillas[1], { fila: -1 }, { fila: 10 }, { fila: null }, { columna: -1 },
    { columna: 10 }, { columna: 1.5 }, { valor: 'texto' }, { valor: -6 }
  ]) {
    responder([{ ...partida, casillas: [{ ...casillas[0], ...cambio }, ...casillas.slice(1)] }])
    await expect(recuperarPartida('abc', 'x')).rejects.toThrow('Casilla')
  }
})

it('almacena solo el par afectado, la versión y el resultado en una única llamada', async () => {
  const final = tablero.map(fila => fila.map(() => 0))
  final[0][0] = 5
  final[7][1] = -5
  const jugada = proponer({ ...partida, tablero: final }, 'azul', [0, 0], [0, 1])
  responder({ ...partida, version: 4, resultado: 'azul', estado: 'finalizada' })
  expect(await guardarJugada(partida, jugada)).toMatchObject({ resultado: 'azul', version: 4 })
  expect(fetch).toHaveBeenCalledTimes(1)
  const [ruta, peticion] = fetch.mock.calls[0]
  expect(ruta).toMatch(/rpc\/guardar_jugada$/)
  expect(JSON.parse(peticion.body)).toEqual({
    p_id: 'abc', p_version: 3, p_resultado: 'azul',
    p_cambios: [{ fila: 0, columna: 0, valor: 0 }, { fila: 0, columna: 1, valor: 0 }]
  })
})

it('crea el perfil de la sesión sin enviar identificadores ni contraseñas', async () => {
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
  await crearPerfil('  Alba  ')
  const [url, envio] = fetch.mock.calls[0]
  expect(url).toMatch(/rpc\/crear_perfil_matriz$/)
  expect(envio.method).toBe('POST')
  expect(JSON.parse(envio.body)).toEqual({ p_nombre: 'Alba' })
  expect(envio.headers.Authorization).toBe('Bearer azul')
})
