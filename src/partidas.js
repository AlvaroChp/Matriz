import { api } from './auth.js'
import { LADO, nuevaPartida } from './juego.js'

export function crearPerfil(nombre) {
  return api('rpc/crear_perfil_matriz', { p_nombre: nombre.trim() })
}

export async function consultarInicio() {
  const [partidas, ranking] = await Promise.all([
    api('partidas?select=id,azul,rojo,estado&estado=neq.finalizada&order=creada.desc'),
    api('rpc/ranking', {})
  ])
  if (!Array.isArray(partidas) || !Array.isArray(ranking)) throw new Error('No se pudo leer la sala.')
  return { partidas, ranking }
}

export async function crearPartida() {
  const { tablero, base_roja } = nuevaPartida()
  const id = await api('rpc/crear_partida', { p_tablero: tablero, p_base_roja: base_roja })
  if (typeof id !== 'string') throw new Error('La partida no tiene identificador.')
  return id
}

export function unirse(id) {
  return api('rpc/unirse', { p_id: id })
}

export async function recuperarPartida(id, usuario) {
  // Una consulta con relaciones lee metadatos y casillas en la misma versión.
  const campos = '*,nombre_azul:perfiles!azul(nombre),nombre_rojo:perfiles!rojo(nombre),casillas(fila,columna,valor)'
  const filas = await api('partidas?id=eq.' + id + '&select=' + campos)
  const partida = filas?.[0]
  if (!partida || ![partida.azul, partida.rojo].includes(usuario)) {
    throw new Error('No participas en esta partida.')
  }
  const { casillas, ...datos } = partida
  if (!Number.isInteger(datos.base_roja) || datos.base_roja < 1 || datos.base_roja >= LADO - 1) {
    throw new Error('Posición de base incorrecta.')
  }
  const tablero = Array.from({ length: LADO }, () => Array(LADO))
  if (casillas?.length !== LADO * LADO) throw new Error('Se recibió un tablero incompleto.')
  for (const { fila, columna, valor } of casillas) {
    if (!casillaValida(fila, columna, valor) || tablero[fila][columna] !== undefined) {
      throw new Error('Casilla incorrecta o repetida.')
    }
    tablero[fila][columna] = valor
  }
  return { ...datos, tablero }
}

export function casillaValida(fila, columna, valor) {
  return Number.isInteger(fila) && fila >= 0 && fila < LADO
    && Number.isInteger(columna) && columna >= 0 && columna < LADO
    && (valor === null || (Number.isInteger(valor) && Math.abs(valor) <= 5))
}

export function guardarJugada(partida, jugada) {
  return api('rpc/guardar_jugada', {
    p_id: partida.id,
    p_version: partida.version,
    p_cambios: jugada.cambios,
    p_resultado: jugada.resultado
  })
}
