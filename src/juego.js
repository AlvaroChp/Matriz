export const LADO = 9
const PARES_OBSTACULOS = 3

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
  const base_roja = 1 + Math.floor(azar() * (LADO - 2))
  const fuerzas = [1, 2, 5, 4, 3]
  fuerzas.forEach((fuerza, i) => {
    tablero[1][2 * i] = -fuerza
    tablero[ultimo - 1][ultimo - 2 * i] = fuerza
  })

  // Probamos pares con simetría de giro de 180º, sin repetir candidatos.
  const candidatos = []
  for (let f = 2; f <= 4; f++) {
    // En la fila central basta media fila. El centro no tiene pareja.
    const columnas = f === 4 ? 4 : LADO
    for (let c = 0; c < columnas; c++) candidatos.push([f, c])
  }
  let pares = 0
  while (pares < PARES_OBSTACULOS) {
    const indice = Math.floor(azar() * candidatos.length)
    const [[f, c]] = candidatos.splice(indice, 1)
    tablero[f][c] = tablero[ultimo - f][ultimo - c] = null
    if (conectado(tablero)) pares++
    else tablero[f][c] = tablero[ultimo - f][ultimo - c] = 0
  }
  return { tablero, base_roja, estado: 'en_curso', resultado: null }
}

export function resumen(tablero, jugador) {
  const fichas = tablero.flat().filter(v => color(v) === jugador)
  return {
    fichas: fichas.length,
    fuerza: fichas.reduce((suma, v) => suma + Math.abs(v), 0)
  }
}

// Solo se sortea la columna roja. La azul es su reflejo en la otra pared.
export function baseEn(base_roja, fila, columna) {
  if (fila === 0 && columna === base_roja) return 'rojo'
  if (fila === LADO - 1 && columna === LADO - 1 - base_roja) return 'azul'
  return null
}

export function resultadoFinal(tablero) {
  const fichas = tablero.flat()
  const azul = fichas.some(valor => valor > 0)
  const rojo = fichas.some(valor => valor < 0)
  if (azul && rojo) return null
  if (azul) return 'azul'
  return rojo ? 'rojo' : 'empate'
}

export function destinos({ tablero, estado, base_roja }, jugador, origen) {
  if (estado !== 'en_curso' || !dentro(origen)) return []
  const [f, c] = origen
  if (!jugador || color(tablero[f][c]) !== jugador) return []
  return vecinos(origen).filter(([fila, columna]) => {
    const valor = tablero[fila][columna]
    return valor !== null && color(valor) !== jugador && baseEn(base_roja, fila, columna) !== jugador
  })
}

// Se calcula la propuesta sin tocar el tablero. En línea se espera la confirmación.
export function proponer(partida, jugador, origen, [f, c]) {
  const opciones = destinos(partida, jugador, origen)
  if (!opciones.some(([i, j]) => f === i && c === j)) return null

  const [fila, columna] = origen
  const atacante = partida.tablero[fila][columna]
  const defensor = partida.tablero[f][c]
  const conquista = baseEn(partida.base_roja, f, c) !== null
  // Los signos contrarios hacen la resta. El superviviente siempre queda
  // en el destino. Entrar en la base termina la partida y la deja vacía.
  // A igualdad de fuerza sobrevive el atacante con un punto de su color.
  const fin = conquista ? 0 : (atacante + defensor || Math.sign(atacante))
  const cambios = [
    { fila, columna, valor: 0 },
    { fila: f, columna: c, valor: fin }
  ]
  const tablero = aplicarCambios(partida.tablero, cambios)
  return { cambios, resultado: conquista ? jugador : resultadoFinal(tablero) }
}

export function aplicarCambios(tablero, cambios) {
  const copia = tablero.map(fila => fila.slice())
  for (const { fila, columna, valor } of cambios) copia[fila][columna] = valor
  return copia
}

export function porTiempo(tablero) {
  const saldo = tablero.flat().reduce((suma, valor) => suma + (valor ?? 0), 0)
  if (saldo > 0) return 'azul'
  return saldo < 0 ? 'rojo' : 'empate'
}
