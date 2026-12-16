export const LADO = 10
const PARES_OBSTACULOS = 6

// Una coordenada es [fila, columna]. Las filas se cuentan de arriba abajo.
export function vecinos([f, c]) {
  return [[f - 1, c], [f + 1, c], [f, c - 1], [f, c + 1]]
    .filter(dentro)
}

function dentro([f, c]) {
  return Number.isInteger(f) && Number.isInteger(c)
    && f >= 0 && f < LADO && c >= 0 && c < LADO
}

export function color(valor) {
  if (valor > 0) return 'azul'
  if (valor < 0) return 'rojo'
  return null
}

// Recorremos desde una esquina todas las casillas que no son obstáculos.
export function conectado(tablero) {
  const pendientes = [[0, 0]]
  const visitadas = new Set([0])
  for (const posicion of pendientes) {
    for (const [f, c] of vecinos(posicion)) {
      const id = f * LADO + c
      if (tablero[f][c] !== null && !visitadas.has(id)) {
        pendientes.push([f, c])
        visitadas.add(id)
      }
    }
  }
  return visitadas.size === tablero.flat().filter(v => v !== null).length
}

export function nuevaPartida(azar = Math.random) {
  const tablero = Array.from({ length: LADO }, () => Array(LADO).fill(0))
  const ultimo = LADO - 1
  for (let i = 0; i < 5; i++) {
    tablero[ultimo][2 * i] = i + 1
    tablero[0][ultimo - 2 * i] = -(i + 1)
  }

  // Probamos pares con simetría de giro de 180º, sin repetir candidatos.
  const candidatos = []
  for (let f = 1; f < LADO / 2; f++) {
    for (let c = 0; c < LADO; c++) candidatos.push([f, c])
  }
  let pares = 0
  while (pares < PARES_OBSTACULOS) {
    const indice = Math.floor(azar() * candidatos.length)
    const [[f, c]] = candidatos.splice(indice, 1)
    tablero[f][c] = tablero[ultimo - f][ultimo - c] = null
    if (conectado(tablero)) pares++
    else tablero[f][c] = tablero[ultimo - f][ultimo - c] = 0
  }
  return { tablero, estado: 'en_curso', resultado: null }
}

export function resumen(tablero, jugador) {
  const fichas = tablero.flat().filter(v => color(v) === jugador)
  return {
    fichas: fichas.length,
    fuerza: fichas.reduce((suma, v) => suma + Math.abs(v), 0)
  }
}

export function resultadoFinal(tablero) {
  const hayAzul = resumen(tablero, 'azul').fichas > 0
  const hayRojo = resumen(tablero, 'rojo').fichas > 0
  if (hayAzul && hayRojo) return null
  if (hayAzul) return 'azul'
  if (hayRojo) return 'rojo'
  return 'empate'
}

export function destinos({ tablero, estado }, jugador, origen) {
  if (estado !== 'en_curso' || !dentro(origen)) return []
  const [f, c] = origen
  if (!jugador || color(tablero[f][c]) !== jugador) return []
  return vecinos(origen).filter(([fila, columna]) => {
    const valor = tablero[fila][columna]
    return valor !== null && color(valor) !== jugador
  })
}

// Se calcula la propuesta sin tocar el tablero. En línea se espera la confirmación.
export function proponer(partida, jugador, origen, [f, c]) {
  const opciones = destinos(partida, jugador, origen)
  if (!opciones.some(([i, j]) => f === i && c === j)) return null

  const [fila, columna] = origen
  const atacante = partida.tablero[fila][columna]
  const defensor = partida.tablero[f][c]
  let inicio = 0
  let fin = atacante
  if (defensor !== 0) {
    // Al restar el signo, tanto una ficha azul como una roja pierden un punto.
    inicio = Math.abs(atacante) > Math.abs(defensor) ? atacante - Math.sign(atacante) : 0
    fin = Math.abs(defensor) > Math.abs(atacante) ? defensor - Math.sign(defensor) : 0
  }
  const cambios = [
    { fila, columna, valor: inicio },
    { fila: f, columna: c, valor: fin }
  ]
  const tablero = aplicarCambios(partida.tablero, cambios)
  return { cambios, resultado: resultadoFinal(tablero) }
}

export function aplicarCambios(tablero, cambios) {
  const copia = tablero.map(fila => fila.slice())
  for (const { fila, columna, valor } of cambios) copia[fila][columna] = valor
  return copia
}
