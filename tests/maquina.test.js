import { afterEach, expect, it, vi } from 'vitest'
import { decidir, iniciarMaquina, INTERVALO_MAQUINA, jugarLocal } from '../src/maquina.js'
import { nuevaPartida } from '../src/juego.js'

afterEach(() => vi.useRealTimers())

it('la máquina rodea el muro, se acerca y combate aunque el usuario no actúe', () => {
  vi.useFakeTimers()
  let partida = nuevaPartida(() => 0)
  partida.tablero.forEach(fila => fila.fill(0))
  partida.tablero[0].splice(0, 3, 5, null, -5)
  const parar = iniciarMaquina(() => partida, nueva => { partida = nueva })
  vi.advanceTimersByTime(INTERVALO_MAQUINA - 1)
  expect(partida.tablero[0][2]).toBe(-5)
  vi.advanceTimersByTime(1)
  expect(partida.tablero[1][2]).toBe(-5)
  expect(partida.estado).toBe('en_curso')
  vi.advanceTimersByTime(3 * INTERVALO_MAQUINA)
  expect(partida.resultado).toBe('empate')
  expect(partida.estado).toBe('finalizada')
  vi.advanceTimersByTime(INTERVALO_MAQUINA)
  expect(vi.getTimerCount()).toBe(0)
  parar()
})

it('prioriza el combate adyacente y descuenta solo un punto al ganador', () => {
  const partida = nuevaPartida(() => 0)
  partida.tablero[0][0] = 2
  const siguiente = jugarLocal(partida, decidir(partida))
  expect(siguiente.tablero[0].slice(0, 2)).toEqual([0, -4])
  expect(partida.tablero[0][1]).toBe(-5)
})

it('al abandonar o reiniciar deja de actuar el intervalo anterior', () => {
  vi.useFakeTimers()
  const actualizar = vi.fn()
  const parar = iniciarMaquina(() => nuevaPartida(() => 0), actualizar)
  parar()
  vi.advanceTimersByTime(5000)
  expect(actualizar).not.toHaveBeenCalled()
})

it('una partida real desde las diez fichas puede terminar en victoria', () => {
  let partida = nuevaPartida(() => 0)
  for (let i = 0; i < 100 && !partida.resultado; i++) {
    partida = jugarLocal(partida, decidir(partida))
  }
  expect(partida.estado).toBe('finalizada')
  expect(partida.resultado).toBe('rojo')
})
