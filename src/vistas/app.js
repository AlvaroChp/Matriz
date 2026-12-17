import { entrar, entrarInvitado, recuperar, registrar, salir } from '../auth.js'
import { configurado } from '../config.js'
import { crearPerfil, crearPartida, unirse, consultarInicio } from '../partidas.js'
import { icono } from './iconos.js'
import { mostrarPartida } from './partida.js'

const pagina = document.querySelector('#pagina')
const cuenta = document.querySelector('#cuenta')
const ayuda = document.querySelector('#ayuda')
ayuda.insertAdjacentHTML('afterbegin', icono('ayuda'))
ayuda.onclick = () => document.querySelector('dialog').showModal()
let usuario
let limpiar
let mensaje = ''

function cabecera() {
  if (usuario) {
    cuenta.innerHTML = '<button class="texto">Cerrar sesión' + icono('entrar') + '</button>'
    cuenta.querySelector('button').onclick = async () => {
      try {
        await salir()
      } catch {
        mensaje = 'Sesión local cerrada. No se pudo confirmar la salida en el servidor.'
      }
      usuario = null
      location.hash = 'acceso'
    }
  } else {
    cuenta.innerHTML = '<a class="boton compacto" href="#registro">' + icono('entrar') + 'Jugar online</a>'
  }
}

function accesoRapido() {
  pagina.innerHTML = `<section class="formulario caja">
    <h1>Jugar online</h1>
    <form>
      <label>Nombre de jugador<input name="nombre" autocomplete="nickname" minlength="2" maxlength="24" required></label>
      <label>Correo o alias<input name="alias" placeholder="123@123.123" autocomplete="off" maxlength="100" required></label>
      <small>Puedes inventarlo. El perfil de invitado se pierde al cerrar sesión.</small>
      <p role="alert"></p>
      <button class="boton principal">Entrar a jugar</button>
    </form>
    <p><a href="#acceso">Iniciar sesión</a> · <a href="#cuenta">Crear cuenta permanente</a></p>
  </section>`
  const form = pagina.querySelector('form')
  const boton = form.querySelector('button')
  const alerta = form.querySelector('[role=alert]')
  form.onsubmit = async evento => {
    evento.preventDefault()
    const nombre = form.elements.nombre.value.trim()
    const alias = form.elements.alias.value.trim()
    if (nombre.length < 2 || !alias) {
      alerta.textContent = 'Escribe un nombre de al menos dos caracteres y un alias.'
      return
    }
    boton.disabled = true
    try {
      usuario = await entrarInvitado(nombre, alias)
      location.hash = 'inicio'
    } catch (error) {
      alerta.textContent = error.message
      boton.disabled = false
    }
  }
}

function formulario(alta) {
  const titulo = alta ? 'Crear cuenta' : 'Iniciar sesión'
  pagina.innerHTML = `<section class="formulario caja">
    <h1>${titulo}</h1>
    <form>
      ${alta ? '<label>Nombre de usuario<input name="nombre" autocomplete="nickname" minlength="2" maxlength="24" required></label>' : ''}
      <label>Correo electrónico<input name="email" type="email" autocomplete="email" required></label>
      <label>Contraseña<input name="password" type="password" minlength="${alta ? 8 : 1}" autocomplete="${alta ? 'new' : 'current'}" required></label>
      ${alta ? '<small>Usa al menos 8 caracteres.</small>' : ''}
      <p role="alert"></p>
      <button class="boton principal">${titulo}</button>
    </form>
    <p>${alta ? '¿Ya tienes cuenta? <a href="#acceso">Inicia sesión</a>' : '<a href="#registro">Entrar sin contraseña</a> · <a href="#cuenta">Crear cuenta</a>'}</p>
    <a class="texto" href="#maquina">${icono('robot')}Jugar contra la máquina</a>
  </section>`
  const alerta = pagina.querySelector('[role=alert]')
  const form = pagina.querySelector('form')
  alerta.textContent = configurado ? mensaje : 'Configura Supabase para usar las cuentas y las partidas online.'
  mensaje = ''
  form.onsubmit = async evento => {
    evento.preventDefault()
    const { nombre, email, password } = Object.fromEntries(new FormData(form))
    if (alta && nombre.trim().length < 2) {
      alerta.textContent = 'El nombre necesita al menos dos caracteres.'
      return
    }
    const boton = form.querySelector('button')
    boton.disabled = true
    try {
      usuario = alta ? await registrar(nombre.trim(), email, password) : await entrar(email, password)
      if (!usuario) mensaje = 'Confirma tu correo para iniciar sesión.'
      location.hash = usuario ? 'inicio' : 'acceso'
    } catch (error) {
      alerta.textContent = error.message
    } finally {
      boton.disabled = false
    }
  }
}

function completarPerfil() {
  pagina.innerHTML = `<section class="formulario caja">
    <h1>Crea tu perfil de Matriz</h1>
    <p>Ya has iniciado sesión. Elige el nombre que verán los demás jugadores en la sala y el ranking.</p>
    <form>
      <label>Nombre de jugador<input name="nombre" autocomplete="nickname" minlength="2" maxlength="24" required></label>
      <p role="alert"></p>
      <button class="boton principal">Crear perfil y entrar</button>
    </form>
  </section>`
  const form = pagina.querySelector('form')
  const boton = form.querySelector('button')
  const alerta = form.querySelector('[role=alert]')
  form.onsubmit = async evento => {
    evento.preventDefault()
    const nombre = form.elements.nombre.value.trim()
    if (nombre.length < 2) {
      alerta.textContent = 'El nombre necesita al menos dos caracteres.'
      return
    }
    boton.disabled = true
    try {
      await crearPerfil(nombre)
      if (form.isConnected) navegar()
    } catch (error) {
      alerta.textContent = error.message
      boton.disabled = false
    }
  }
}

function inicio() {
  pagina.innerHTML = `<section class="inicio">
    <h1>Hola, <span></span></h1>
    <div class="acciones">
      <button id="crear" class="boton principal">${icono('mas')}Crear partida online</button>
      <a class="boton secundario" href="#maquina">${icono('robot')}Contra la máquina</a>
    </div>
    <p role="alert"></p>
    <div class="listas">
      <section class="caja"><h2>Partidas disponibles</h2><div id="salas">Cargando partidas…</div></section>
      <section class="caja"><h2>${icono('copa')}Ranking</h2>
        <table>
          <thead><tr><th>#</th><th>Jugador</th><th>G</th><th>P</th><th>E</th></tr></thead>
          <tbody></tbody>
        </table>
        <small>G · Ganadas &nbsp; P · Perdidas &nbsp; E · Empatadas</small>
      </section>
    </div>
  </section>`
  const titulo = pagina.querySelector('h1 span')
  titulo.textContent = usuario.nombre || usuario.user_metadata?.nombre || 'jugador'
  const crear = pagina.querySelector('#crear')
  const salas = pagina.querySelector('#salas')
  const cuerpo = pagina.querySelector('tbody')
  const alerta = pagina.querySelector('[role=alert]')
  let activo = true
  let ocupado = false
  let reloj
  let errorDeCarga = false
  crear.disabled = true

  async function abrir(id, propia) {
    if (ocupado) return
    alerta.textContent = ''
    ocupado = true
    crear.disabled = true
    try {
      if (!id) id = await crearPartida()
      else if (!propia) await unirse(id)
      if (activo) location.hash = 'partida/' + id
    } catch (error) {
      alerta.textContent = error.status === 409 ? 'Esa partida ya tiene rival.' : error.message
    } finally {
      crear.disabled = false
      ocupado = false
    }
  }
  crear.onclick = () => abrir()

  async function cargar() {
    try {
      const { partidas, ranking } = await consultarInicio()
      if (!activo || ocupado) return
      const nombres = new Map(ranking.map(fila => [fila.id, fila.nombre]))
      if (!nombres.has(usuario.id)) {
        activo = false
        completarPerfil()
        return
      }
      if (errorDeCarga) alerta.textContent = ''
      errorDeCarga = false
      crear.disabled = false
      usuario.nombre = nombres.get(usuario.id)
      titulo.textContent = usuario.nombre
      salas.textContent = partidas.length ? '' : 'No hay partidas abiertas. ¡Crea la primera!'
      for (const partida of partidas) {
        const propia = [partida.azul, partida.rojo].includes(usuario.id)
        const fila = document.createElement('div')
        fila.className = 'sala'
        const rival = usuario.id === partida.azul ? partida.rojo : partida.azul
        const nombre = document.createElement('span')
        nombre.textContent = rival ? nombres.get(rival) : 'Tu partida · Esperando rival'
        const boton = document.createElement('button')
        boton.className = 'boton compacto'
        boton.textContent = propia ? 'Volver' : 'Unirse'
        boton.onclick = () => abrir(partida.id, propia)
        fila.append(nombre, boton)
        salas.append(fila)
      }
      cuerpo.replaceChildren()
      ranking.forEach(({ nombre, ganadas, perdidas, empatadas }, i) => {
        const fila = cuerpo.insertRow()
        for (const dato of [i + 1, nombre, ganadas, perdidas, empatadas]) fila.insertCell().textContent = dato
      })
    } catch (error) {
      errorDeCarga = true
      alerta.textContent = error.message
    } finally {
      if (activo) reloj = setTimeout(cargar, 5000)
    }
  }
  cargar()
  return () => { activo = false; clearTimeout(reloj) }
}

function navegar() {
  limpiar?.()
  limpiar = null
  cabecera()
  const ruta = location.hash.slice(1) || (usuario ? 'inicio' : 'maquina')
  const partida = /^partida\/([a-f0-9-]{36})$/.exec(ruta)
  if (ruta === 'maquina') limpiar = mostrarPartida(pagina, usuario)
  else if (!usuario) {
    if (!['acceso', 'registro', 'cuenta'].includes(ruta)) history.replaceState(null, '', '#acceso')
    if (ruta === 'registro') accesoRapido()
    else formulario(ruta === 'cuenta')
  } else if (partida) limpiar = mostrarPartida(pagina, usuario, partida[1])
  else {
    history.replaceState(null, '', '#inicio')
    limpiar = inicio()
  }
  window.scrollTo(0, 0)
}

window.addEventListener('sesion-caducada', () => {
  usuario = null
  mensaje = 'Tu sesión ha caducado. Inicia sesión de nuevo.'
  location.hash = 'acceso'
})
// Una entrada o salida desde otra pestaña también cambia la identidad aquí.
window.addEventListener('storage', evento => {
  if (evento.key?.startsWith('matriz:sesion:') && (!evento.newValue || !evento.oldValue)) location.reload()
})
window.addEventListener('hashchange', navegar)
if (location.hash.includes('access_token=') || location.hash.includes('error_description=')) {
  history.replaceState(null, '', '#acceso')
}
try {
  usuario = await recuperar()
  if (usuario) usuario.nombre = usuario.user_metadata?.nombre
} catch (error) {
  mensaje = error.message
  history.replaceState(null, '', '#acceso')
}
navegar()
