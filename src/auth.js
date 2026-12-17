import { url, clave } from './config.js'

const almacenamiento = 'matriz:sesion:' + url
const caducada = 'La sesión ha caducado. Vuelve a iniciar sesión.'
const incorrecta = 'El servidor ha enviado una respuesta incorrecta.'
const mensajes = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Confirma tu correo antes de iniciar sesión.',
  email_exists: 'Este correo ya tiene cuenta. Inicia sesión con tu contraseña habitual para acceder a Matriz.',
  user_already_exists: 'Este correo ya tiene cuenta. Inicia sesión con tu contraseña habitual para acceder a Matriz.',
  weak_password: 'La contraseña no cumple los requisitos de seguridad.',
  email_address_invalid: 'Revisa la dirección de correo.',
  401: caducada,
  403: 'No tienes permiso para realizar esta acción.',
  409: 'La partida ha cambiado. Vuelve a intentarlo.',
  429: 'Demasiados intentos. Espera un poco y vuelve a intentarlo.'
}

function error(mensaje, status) {
  return Object.assign(new Error(mensaje), { status })
}

// La clave pública va en apikey. Solo enviamos como Bearer el token del usuario.
async function pedir(ruta, cuerpo, acceso) {
  if (!url || !clave) throw error('Falta configurar Supabase.', 0)
  const headers = { apikey: clave, 'Content-Type': 'application/json' }
  if (acceso) headers.Authorization = 'Bearer ' + acceso
  let respuesta
  try {
    respuesta = await fetch(url + ruta, {
      method: cuerpo === undefined ? 'GET' : 'POST',
      headers,
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15000)
    })
  } catch {
    throw error('No se pudo conectar con el servidor. Comprueba tu conexión.', 0)
  }
  if (respuesta.status === 204) {
    if (ruta.startsWith('/auth/') && !ruta.startsWith('/auth/v1/logout')) throw error(incorrecta, 204)
    return null
  }
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = mensajes[datos?.error_code] || mensajes[respuesta.status]
    throw error(mensaje || 'El servidor no pudo completar la solicitud.', respuesta.status)
  }
  if (datos === null) throw error(incorrecta, respuesta.status)
  return datos
}

function valida(sesion) {
  return typeof sesion?.access_token === 'string' && sesion.access_token.length > 0
    && typeof sesion.refresh_token === 'string' && sesion.refresh_token.length > 0
    && Number.isFinite(sesion.expires_at)
}

function guardar(datos) {
  const sesion = {
    access_token: datos.access_token,
    refresh_token: datos.refresh_token,
    expires_at: datos.expires_at ?? Date.now() / 1000 + datos.expires_in
  }
  if (!valida(sesion) || !datos.user?.id) throw error(incorrecta, 200)
  localStorage.setItem(almacenamiento, JSON.stringify(sesion))
  return datos.user
}

function leer() {
  try {
    const sesion = JSON.parse(localStorage.getItem(almacenamiento))
    if (valida(sesion)) return sesion
  } catch {
    localStorage.removeItem(almacenamiento)
  }
  return null
}

export async function registrar(nombre, email, password) {
  const datos = await pedir('/auth/v1/signup', { email, password, data: { nombre, matriz: true } })
  // Con la confirmación de correo activada, Auth devuelve solo el usuario.
  return datos.id ? null : guardar(datos)
}

// El alias escrito no acredita la propiedad de un correo. Cada invitado
// recibe una identidad aislada y solo conserva la sesión de este navegador.
export async function entrarInvitado(nombre, alias) {
  const email = 'matriz-' + crypto.randomUUID() + '@example.invalid'
  const datos = await pedir('/auth/v1/signup', {
    email, password: crypto.randomUUID() + 'Aa1!',
    data: { nombre, alias, matriz: true, invitado: true }
  })
  return guardar(datos)
}

export async function entrar(email, password) {
  const datos = await pedir('/auth/v1/token?grant_type=password', { email, password })
  return guardar(datos)
}

function invalidar() {
  localStorage.removeItem(almacenamiento)
  window.dispatchEvent(new Event('sesion-caducada'))
}

async function renovar(refresh_token) {
  let datos
  try {
    datos = await pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token })
  } catch (fallo) {
    if ([400, 401, 403].includes(fallo.status) && leer()?.refresh_token === refresh_token) {
      invalidar()
      throw error(caducada, fallo.status)
    }
    throw fallo
  }
  // Evita restaurar una sesión cerrada mientras llegaba la respuesta.
  if (leer()?.refresh_token !== refresh_token) throw error(caducada, 401)
  guardar(datos)
  return datos.access_token
}

// El socket y las peticiones HTTP comparten una única renovación en curso.
let renovacion
export async function token() {
  const sesion = leer()
  if (!sesion) throw error(caducada, 401)
  if (sesion.expires_at > Date.now() / 1000 + 60) return sesion.access_token
  if (!renovacion) {
    renovacion = renovar(sesion.refresh_token).finally(() => { renovacion = null })
  }
  return renovacion
}

async function conSesion(ruta, cuerpo) {
  const acceso = await token()
  try {
    return await pedir(ruta, cuerpo, acceso)
  } catch (fallo) {
    const rechazada = fallo.status === 401 || (ruta === '/auth/v1/user' && fallo.status === 403)
    if (rechazada && leer()?.access_token === acceso) invalidar()
    throw fallo
  }
}

export async function recuperar() {
  if (!leer()) return null
  const usuario = await conSesion('/auth/v1/user')
  if (!usuario?.id) throw error(incorrecta, 200)
  return usuario
}

export async function salir() {
  try {
    if (leer()) await conSesion('/auth/v1/logout?scope=local', {})
  } finally {
    localStorage.removeItem(almacenamiento)
  }
}

export function api(ruta, cuerpo) {
  return conSesion('/rest/v1/' + ruta, cuerpo)
}
