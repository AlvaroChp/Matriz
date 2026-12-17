import { afterEach, expect, it, vi } from 'vitest'
import { decidir, iniciarMaquina, INTERVALO_MAQUINA, jugarLocal } from '../src/maquina.js'
import { nuevaPartida } from '../src/juego.js'

afterEach(() => vi.useRealTimers())

it('la máquina rodea el muro, se acerca y combate aunque el usuario no actúe', () => {
  vi.useFakeTimers()
  let partida = nuevaPartida(() => 0)
  partida.tablero.forEach(fila => fila.fill(0))
  partida.tablero[7].splice(5, 3, -5, null, 5)
  partida.tablero[8][6] = null
  const parar = iniciarMaquina(() => partida, nueva => { partida = nueva })
  vi.advanceTimersByTime(INTERVALO_MAQUINA - 1)
  expect(partida.tablero[7][5]).toBe(-5)
  vi.advanceTimersByTime(1)
  expect(partida.tablero[6][5]).toBe(-5)
  expect(partida.estado).toBe('en_curso')
  vi.advanceTimersByTime(3 * INTERVALO_MAQUINA)
  expect(partida.resultado).toBe('rojo')
  expect(partida.tablero[7][7]).toBe(-1)
  expect(partida.estado).toBe('finalizada')
  vi.advanceTimersByTime(INTERVALO_MAQUINA)
  expect(vi.getTimerCount()).toBe(0)
  parar()
})

it('avanza por la defensa hasta la bandera y conserva su ubicación', () => {
  const partida = nuevaPartida(() => 0)
  partida.tablero[6][7] = -5
  partida.tablero[7][7] = 2
  const siguiente = jugarLocal(partida, decidir(partida))
  expect(siguiente.tablero[7][7]).toBe(-3)
  expect(siguiente.base_roja).toBe(1)
  expect(decidir(siguiente).resultado).toBe('rojo')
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

it('la máquina se detiene si no hay fichas rojas', () => {
  vi.useFakeTimers()
  const partida = nuevaPartida(() => 0)
  partida.tablero[1].fill(0)
  const actualizar = vi.fn()
  iniciarMaquina(() => partida, actualizar)
  vi.advanceTimersByTime(INTERVALO_MAQUINA)
  expect(actualizar).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})
