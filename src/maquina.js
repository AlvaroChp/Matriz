import { aplicarCambios, proponer, vecinos } from './juego.js'

export const INTERVALO_MAQUINA = 1400

// Desde todas las azules, exploramos primero la distancia 1, luego la 2...
// La primera roja encontrada puede avanzar un paso o combatir directamente.
export function decidir(partida) {
  const { tablero } = partida
  const pendientes = []
  const visitadas = tablero.map((fila, f) => fila.map((valor, c) => {
    if (valor > 0) pendientes.push([f, c])
    return valor !== 0
  }))
  for (const destino of pendientes) {
    for (const [f, c] of vecinos(destino)) {
      if (tablero[f][c] < 0) return proponer(partida, 'rojo', [f, c], destino)
      if (!visitadas[f][c]) {
        pendientes.push([f, c])
        visitadas[f][c] = true
      }
    }
  }
  return null
}

export function jugarLocal(partida, jugada) {
  return {
    tablero: aplicarCambios(partida.tablero, jugada.cambios),
    estado: jugada.resultado ? 'finalizada' : 'en_curso',
    resultado: jugada.resultado
  }
}

export function iniciarMaquina(leer, actualizar) {
  const reloj = setInterval(() => {
    const partida = leer()
    const jugada = decidir(partida)
    if (jugada) actualizar(jugarLocal(partida, jugada))
    else clearInterval(reloj)
  }, INTERVALO_MAQUINA)
  return () => clearInterval(reloj)
}
