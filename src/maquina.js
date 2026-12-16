import { aplicarCambios, baseEn, LADO, proponer, vecinos } from './juego.js'

export const INTERVALO_MAQUINA = 1400

// Buscamos desde la base azul la roja más próxima. Si hay una ficha
// azul en el camino se combate al alcanzarla. La base propia es infranqueable.
export function decidir(partida) {
  const { tablero, base_roja } = partida
  const pendientes = [[LADO - 1, LADO - 1 - base_roja]]
  const visitadas = tablero.map((fila, f) => fila.map((valor, c) =>
    valor === null || baseEn(base_roja, f, c) !== null
  ))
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
    base_roja: partida.base_roja,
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
