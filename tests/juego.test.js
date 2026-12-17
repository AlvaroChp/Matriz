import { describe, expect, it } from 'vitest'
import { porTiempo, aplicarCambios, baseEn, conectado, destinos, nuevaPartida, proponer, resultadoFinal, resumen } from '../src/juego.js'

function duelo(azul, rojo) {
  const tablero = Array.from({ length: 9 }, () => Array(9).fill(0))
  tablero[0][0] = azul
  tablero[0][1] = -rojo
  return { tablero, base_roja: 4, estado: 'en_curso' }
}

describe('Preparación', () => {
  it('genera terreno simétrico y accesible con distintas semillas', () => {
    let n = 1
    const azar = () => (n = (n * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 50; i++) {
      const { tablero, base_roja } = nuevaPartida(azar)
      expect(base_roja).toBeGreaterThanOrEqual(1)
      expect(base_roja).toBeLessThanOrEqual(7)
      expect(baseEn(base_roja, 0, base_roja)).toBe('rojo')
      expect(baseEn(base_roja, 8, 8 - base_roja)).toBe('azul')
      expect(tablero[0][base_roja]).toBe(0)
      expect(tablero[8][8 - base_roja]).toBe(0)
      expect(tablero).toHaveLength(9)
      expect(tablero.every(fila => fila.length === 9)).toBe(true)
      const muros = tablero.flat().map(v => v === null)
      expect(muros.filter(Boolean)).toHaveLength(6)
      expect(muros).toEqual(muros.slice().reverse())
      expect(conectado(tablero)).toBe(true)
    }
  })

  it('retira el par que dejaría aislada la casilla [3, 0]', () => {
    const valores = [0, 0, 9.1 / 21, 16.1 / 20]
    const { tablero } = nuevaPartida(() => valores.shift() ?? 0)
    expect(tablero[4][0]).toBe(0)
    expect(tablero[4][8]).toBe(0)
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
    expect(partida.tablero[1].filter(Boolean)).toEqual([-1, -2, -5, -4, -3])
    expect(partida.tablero[7].filter(Boolean)).toEqual([3, 4, 5, 2, 1])
    expect(partida.base_roja).not.toBe(anterior.base_roja)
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

describe('Combate y conquista', () => {
  it.each([[5, 3, 2], [2, 4, -2]])(
    '%i contra %i deja la diferencia en el destino en ambas direcciones', (a, r, resto) => {
      const partida = duelo(a, r)
      partida.tablero[5][5] = r - a
      const azul = proponer(partida, 'azul', [0, 0], [0, 1])
      const rojo = proponer(partida, 'rojo', [0, 1], [0, 0])
      expect(aplicarCambios(partida.tablero, azul.cambios)[0].slice(0, 2)).toEqual([0, resto])
      expect(aplicarCambios(partida.tablero, rojo.cambios)[0].slice(0, 2)).toEqual([resto, 0])
      expect(azul.resultado).toBeNull()
      expect(rojo.resultado).toBe(azul.resultado)
    }
  )

  it.each([['azul', 1, 0, 2], ['rojo', 7, 8, 6]])(
    'el equipo %s puede conquistar con un 1 y no puede pisar su base', (equipo, fila, pared, columna) => {
      const partida = nuevaPartida(() => 0.2)
      const valor = equipo === 'azul' ? 1 : -1
      partida.tablero[fila][columna] = valor
      partida.tablero[8 - fila][8 - columna] = valor
      expect(proponer(partida, equipo, [8 - fila, 8 - columna], [8 - pared, 8 - columna])).toBeNull()
      const jugada = proponer(partida, equipo, [fila, columna], [pared, columna])
      expect(jugada.resultado).toBe(equipo)
      expect(aplicarCambios(partida.tablero, jugada.cambios)[pared][columna]).toBe(0)
    }
  )

  it.each([[5, 3, 'azul'], [2, 4, 'rojo']])(
    'gana el único equipo con fichas tras %i contra %i, ataque quien ataque', (a, r, ganador) => {
      const partida = duelo(a, r)
      partida.tablero[4][4] = null
      expect(proponer(partida, 'azul', [0, 0], [0, 1]).resultado).toBe(ganador)
      expect(proponer(partida, 'rojo', [0, 1], [0, 0]).resultado).toBe(ganador)
    }
  )

  it.each([1, 3, 5])('a igualdad de fuerza %i gana el atacante con un punto', fuerza => {
    const partida = duelo(fuerza, fuerza)
    const azul = proponer(partida, 'azul', [0, 0], [0, 1])
    const rojo = proponer(partida, 'rojo', [0, 1], [0, 0])
    expect(azul.resultado).toBe('azul')
    expect(rojo.resultado).toBe('rojo')
    expect(aplicarCambios(partida.tablero, azul.cambios)[0].slice(0, 2)).toEqual([0, 1])
    expect(aplicarCambios(partida.tablero, rojo.cambios)[0].slice(0, 2)).toEqual([-1, 0])
  })

  it('la partida sigue si queda otra ficha del defensor', () => {
    const partida = duelo(3, 3)
    partida.tablero[5][5] = -1
    expect(proponer(partida, 'azul', [0, 0], [0, 1]).resultado).toBeNull()
  })

  it('mantiene el empate para tableros vacíos', () => {
    expect(resultadoFinal(duelo(0, 0).tablero)).toBe('empate')
  })
})

it.each([[5, 2, 'azul'], [2, 4, 'rojo'], [3, 3, 'empate']])(
  'al vencer el minuto decide la fuerza total de %i contra %i', (a, r, resultado) => {
    expect(porTiempo([[a, null, -r], [1, 1, -2]])).toBe(resultado)
  }
)
