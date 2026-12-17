import { baseEn, color, destinos, LADO } from '../juego.js'

const letras = 'ABCDEFGHI'

// Los botones se crean una sola vez para conservar el foco al mover.
export function crearTablero(contenedor, elegir) {
  const botones = []
  for (let f = 0; f < LADO; f++) {
    for (let c = 0; c < LADO; c++) {
      const boton = document.createElement('button')
      boton.type = 'button'
      boton.onclick = () => elegir([f, c])
      contenedor.append(boton)
      botones.push(boton)
    }
  }

  return function pintar(partida, jugador, seleccion) {
    const opciones = seleccion ? destinos(partida, jugador, seleccion) : []
    botones.forEach((boton, i) => {
      const f = Math.floor(i / LADO)
      const c = i % LADO
      const valor = partida.tablero[f][c]
      const bando = color(valor)
      const base = baseEn(partida.base_roja, f, c)
      const elegida = seleccion?.[0] === f && seleccion[1] === c
      const posible = opciones.some(([a, b]) => a === f && b === c)
      let texto = 'vacía'
      let tipo = (f + c) % 2 ? 'casilla' : 'casilla impar'
      if (base) {
        tipo += ' base ' + base
        texto = base === 'azul' ? 'base azul' : 'base roja'
        if (!partida.porTiempo && partida.cambios?.length !== 0 &&
            partida.resultado && partida.resultado !== 'empate' && partida.resultado !== base &&
            partida.tablero.some(fila => fila.some(v => color(v) === base))) {
          tipo += ' capturada'
          texto += ', conquistada'
        }
      } else if (valor === null) {
        tipo += ' obstaculo'
        texto = 'obstáculo'
      } else if (bando) {
        tipo += ' ' + bando
        texto = 'equipo ' + bando + ', fuerza ' + Math.abs(valor)
      }
      if (bando === jugador && partida.estado === 'en_curso') tipo += ' propia'
      if (elegida) tipo += ' elegida'
      if (posible) {
        tipo += ' posible'
        texto += base ? ', conquistar' : bando ? ', combatir' : ', mover'
      }
      boton.className = tipo
      boton.setAttribute('aria-label', letras[c] + (LADO - f) + ', ' + texto)
      boton.setAttribute('aria-pressed', String(elegida))
      if (boton.dataset.valor !== String(valor)) {
        boton.dataset.valor = valor
        boton.innerHTML = bando ? '<span class="ficha">' + Math.abs(valor) + '</span>' : ''
      }
    })
  }
}
