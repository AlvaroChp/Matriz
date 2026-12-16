import { describe, expect, it } from 'vitest'
import { aplicarCambios, conectado, destinos, nuevaPartida, proponer, resultadoFinal, resumen } from '../src/juego.js'

function duelo(azul, rojo) {
  const tablero = Array.from({ length: 10 }, () => Array(10).fill(0))
  tablero[0][0] = azul
  tablero[0][1] = -rojo
  return { tablero, estado: 'en_curso' }
}

describe('Preparación', () => {
  it('genera terreno simétrico y accesible con distintas semillas', () => {
    let n = 1
    const azar = () => (n = (n * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 50; i++) {
      const { tablero } = nuevaPartida(azar)
      expect(tablero).toHaveLength(10)
      expect(tablero.every(fila => fila.length === 10)).toBe(true)
      const muros = tablero.flat().map(v => v === null)
      expect(muros.filter(Boolean)).toHaveLength(12)
      expect(muros).toEqual(muros.slice().reverse())
      expect(conectado(tablero)).toBe(true)
    }
  })

  it('retira el par que dejaría aislada la casilla [2, 0]', () => {
    const valores = [0, 10.1 / 39, 18.1 / 38]
    const { tablero } = nuevaPartida(() => valores.shift() ?? 0)
    expect(tablero[3][0]).toBe(0)
    expect(tablero[6][9]).toBe(0)
    expect(conectado(tablero)).toBe(true)
  })

  it('detecta una barrera infranqueable', () => {
    const { tablero } = duelo(2, 1)
    tablero[2].fill(null)
    expect(conectado(tablero)).toBe(false)
  })

  it('reinicia sin compartir filas, fichas ni resultado con la anterior', () => {
    const anterior = nuevaPartida(() => 0)
    anterior.tablero[0][1] = 0
    anterior.resultado = 'empate'
    const partida = nuevaPartida(() => 0.9)
    expect(partida.tablero).not.toEqual(anterior.tablero)
    expect(partida.resultado).toBeNull()
    expect(partida.estado).toBe('en_curso')
    expect(partida.tablero[0].filter(Boolean)).toEqual([-5, -4, -3, -2, -1])
    expect(partida.tablero[9].filter(Boolean)).toEqual([1, 2, 3, 4, 5])
    for (const jugador of ['azul', 'rojo']) {
      expect(resumen(partida.tablero, jugador)).toEqual({ fichas: 5, fuerza: 15 })
    }
  })
})

describe('Movimiento', () => {
  it('admite los cuatro vecinos ortogonales y deja intacta la propuesta hasta aplicarla', () => {
    const partida = duelo(3, 5)
    partida.tablero[4][5] = -2
    expect(destinos(partida, 'rojo', [4, 5])).toEqual([[3, 5], [5, 5], [4, 4], [4, 6]])
    const jugada = proponer(partida, 'rojo', [4, 5], [4, 4])
    expect(jugada.resultado).toBeNull()
    expect(jugada.cambios).toHaveLength(2)
    const nuevo = aplicarCambios(partida.tablero, jugada.cambios)
    expect(nuevo[4].slice(4, 6)).toEqual([-2, 0])
    expect(partida.tablero[4].slice(4, 6)).toEqual([0, -2])
  })

  it('descarta obstáculos, aliados y límites', () => {
    const partida = duelo(2, 2)
    expect(destinos(partida, 'azul', [0, 0])).toEqual([[1, 0], [0, 1]])
    partida.tablero[1][0] = null
    partida.tablero[0][1] = 5
    expect(destinos(partida, 'azul', [0, 0])).toEqual([])
  })

  it.each([
    ['origen fuera', [-1, 0], [0, 0]], ['fracción', [1, 0.5], [0, 0]],
    ['límite inferior', [10, 0], [9, 0]], ['fuera a la derecha', [1, 10], [1, 9]],
    ['destino fuera', [0, 0], [0, -1]], ['diagonal', [0, 0], [1, 1]],
    ['salto', [0, 0], [2, 0]], ['misma casilla', [0, 0], [0, 0]],
    ['ficha rival', [0, 1], [1, 1]], ['origen vacío', [1, 0], [2, 0]]
  ])('rechaza %s', (_, origen, destino) => {
    expect(proponer(duelo(4, 3), 'azul', origen, destino)).toBeNull()
  })

  it('impide actuar sin color, en espera y al terminar', () => {
    const partida = duelo(4, 5)
    expect(destinos(partida, null, [1, 0])).toEqual([])
    for (const estado of ['esperando', 'finalizada']) {
      partida.estado = estado
      expect(proponer(partida, 'azul', [0, 0], [0, 1])).toBeNull()
    }
  })
})

describe('Combate y final', () => {
  it.each([
    [5, 3, [4, 0], 'azul'], [2, 4, [0, -3], 'rojo'], [3, 3, [0, 0], 'empate']
  ])('%i contra %i da el mismo resultado en las dos direcciones', (a, r, casillas, resultado) => {
    const partida = duelo(a, r)
    for (const jugada of [
      proponer(partida, 'azul', [0, 0], [0, 1]),
      proponer(partida, 'rojo', [0, 1], [0, 0])
    ]) {
      const tablero = aplicarCambios(partida.tablero, jugada.cambios)
      expect(tablero[0].slice(0, 2)).toEqual(casillas)
      expect(jugada.resultado).toBe(resultado)
    }
  })

  it('continúa si quedan fichas de ambos colores y permite romper la igualdad inicial de fuerza', () => {
    const partida = duelo(4, 3)
    partida.tablero[5][5] = -1
    const { cambios } = proponer(partida, 'azul', [0, 0], [0, 1])
    const tablero = aplicarCambios(partida.tablero, cambios)
    expect(resultadoFinal(tablero)).toBeNull()
    expect(resumen(tablero, 'azul').fuerza).toBe(3)
    expect(resumen(tablero, 'rojo').fuerza).toBe(1)
  })
})
