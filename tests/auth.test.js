import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, entrar, entrarInvitado, recuperar, registrar, salir, token } from '../src/auth.js'

const config = vi.hoisted(() => ({ url: 'https://prueba.invalid', clave: 'publica' }))
vi.mock('../src/config.js', () => config)

const usuario = { id: 'a', user_metadata: { nombre: 'Alba' } }
const acceso = {
  user: usuario, access_token: 'acceso', refresh_token: 'renovable', expires_in: 3600
}
const registro = 'matriz:sesion:' + config.url
const correo = 'alba@example.org'
const claveDePrueba = 'solo-para-pruebas'
const ahora = 1700000000

// Se simula el navegador. Response conserva el comportamiento real de .json().
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(ahora * 1000)
  const datos = new Map()
  vi.stubGlobal('localStorage', {
    getItem: clave => datos.get(clave) ?? null,
    setItem: (clave, valor) => datos.set(clave, valor),
    removeItem: clave => datos.delete(clave)
  })
  vi.stubGlobal('window', { dispatchEvent: vi.fn() })
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  config.clave = 'publica'
})

function responder(datos, status = 200) {
  fetch.mockResolvedValueOnce(Response.json(datos, { status }))
}

async function iniciar() {
  responder(acceso)
  return entrar(correo, claveDePrueba)
}

describe('Supabase Auth', () => {
  it('envía el nombre y la marca del juego, espera el correo sin guardar credenciales', async () => {
    responder(usuario)
    expect(await registrar('Alba', correo, claveDePrueba)).toBeNull()
    const [url, envio] = fetch.mock.calls[0]
    expect(url).toBe(config.url + '/auth/v1/signup')
    expect(envio.method).toBe('POST')
    expect(envio.headers).toEqual({ apikey: config.clave, 'Content-Type': 'application/json' })
    expect(JSON.parse(envio.body)).toEqual({
      email: correo, password: claveDePrueba, data: { nombre: 'Alba', matriz: true }
    })
    expect(await recuperar()).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('recibe directamente una sesión si no hace falta confirmar el correo', async () => {
    responder(acceso)
    expect(await registrar('Alba', correo, claveDePrueba)).toEqual(usuario)
    expect(await token()).toBe('acceso')
  })

  it('inicia sesión con contraseña y verifica al usuario de la sesión guardada', async () => {
    expect(await iniciar()).toEqual(usuario)
    const [url, envio] = fetch.mock.calls[0]
    expect(url).toBe(config.url + '/auth/v1/token?grant_type=password')
    expect(JSON.parse(envio.body)).toEqual({ email: correo, password: claveDePrueba })
    expect(JSON.parse(localStorage.getItem(registro))).toEqual({
      access_token: 'acceso', refresh_token: 'renovable', expires_at: ahora + 3600
    })
    responder({ id: 'a', email: correo })
    expect(await recuperar()).toEqual({ id: 'a', email: correo })
    expect(fetch.mock.calls[1][0]).toBe(config.url + '/auth/v1/user')
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer acceso')
  })

  it('borra los datos ilegibles y rechaza el acceso anónimo sin enviar la petición', async () => {
    localStorage.setItem(registro, '{')
    expect(await recuperar()).toBeNull()
    expect(localStorage.getItem(registro)).toBeNull()
    await expect(api('perfiles')).rejects.toMatchObject({ status: 401 })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('cierra solo la sesión actual, admite 204 y no repite el cierre', async () => {
    await iniciar()
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await salir()
    await salir()
    expect(await recuperar()).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][0]).toBe(config.url + '/auth/v1/logout?scope=local')
    expect(fetch.mock.calls[1][1].method).toBe('POST')
  })

  it('borra la sesión local aunque no se pueda contactar con el servidor', async () => {
    await iniciar()
    fetch.mockRejectedValueOnce(new TypeError())
    await expect(salir()).rejects.toThrow('conexión')
    expect(await recuperar()).toBeNull()
  })

  it('muestra errores comprensibles sin repetir el contenido de la respuesta', async () => {
    responder({ error_code: 'invalid_credentials', msg: claveDePrueba }, 400)
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('El correo o la contraseña no son correctos.')
    responder({ error_code: 'email_not_confirmed' }, 400)
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('Confirma tu correo')
    responder({ error_code: 'weak_password' }, 422)
    await expect(registrar('Alba', correo, claveDePrueba)).rejects.toThrow('contraseña')
    expect(await recuperar()).toBeNull()
  })

  it('avisa cuando falta la configuración y evita enviar datos', async () => {
    config.clave = ''
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('configurar Supabase')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rechaza respuestas vacías, sesiones incompletas y usuarios sin id', async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('incorrecta')
    responder({ ...acceso, refresh_token: '' })
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('incorrecta')
    responder({ ...acceso, user: {} })
    await expect(entrar(correo, claveDePrueba)).rejects.toThrow('incorrecta')
    expect(await recuperar()).toBeNull()
    await iniciar()
    responder({})
    await expect(recuperar()).rejects.toThrow('incorrecta')
  })
})

describe('Renovación y peticiones REST', () => {
  it('el socket y REST comparten una renovación y utilizan el nuevo token', async () => {
    await iniciar()
    vi.advanceTimersByTime(3539000)
    expect(await token()).toBe('acceso')
    vi.advanceTimersByTime(2000)
    responder({ ...acceso, access_token: 'nuevo', refresh_token: 'otro', expires_at: ahora + 7141 })
    responder([{ nombre: 'Alba' }])
    const [jwt, perfiles] = await Promise.all([token(), api('perfiles?select=nombre')])
    expect(jwt).toBe('nuevo')
    expect(perfiles).toEqual([{ nombre: 'Alba' }])
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[1][0]).toBe(config.url + '/auth/v1/token?grant_type=refresh_token')
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ refresh_token: 'renovable' })
    const [url, envio] = fetch.mock.calls[2]
    expect(url).toBe(config.url + '/rest/v1/perfiles?select=nombre')
    expect(envio.method).toBe('GET')
    expect(envio.headers.Authorization).toBe('Bearer nuevo')
    expect(JSON.parse(localStorage.getItem(registro)).refresh_token).toBe('otro')
  })

  it('mantiene la sesión si la renovación falla temporalmente y permite reintentar', async () => {
    await iniciar()
    vi.advanceTimersByTime(3600000)
    responder({}, 503)
    await expect(token()).rejects.toMatchObject({ status: 503 })
    responder({ ...acceso, access_token: 'nuevo' })
    expect(await token()).toBe('nuevo')
    expect(window.dispatchEvent).not.toHaveBeenCalled()
  })

  it('invalida la sesión y avisa cuando Supabase rechaza el token de renovación', async () => {
    await iniciar()
    vi.advanceTimersByTime(3600000)
    responder({}, 400)
    await expect(token()).rejects.toThrow('caducado')
    expect(await recuperar()).toBeNull()
    expect(window.dispatchEvent.mock.calls[0][0].type).toBe('sesion-caducada')
  })

  it('una renovación tardía no restaura la sesión que se cerró en otra pestaña', async () => {
    await iniciar()
    vi.advanceTimersByTime(3600000)
    responder({ ...acceso, access_token: 'tardío' })
    const pendiente = token()
    localStorage.removeItem(registro)
    await expect(pendiente).rejects.toMatchObject({ status: 401 })
    expect(await recuperar()).toBeNull()
  })

  it('invalida la sesión rechazada por Auth o REST', async () => {
    await iniciar()
    responder({}, 403)
    await expect(recuperar()).rejects.toMatchObject({ status: 403 })
    expect(await recuperar()).toBeNull()
    await iniciar()
    responder({}, 401)
    await expect(api('partidas')).rejects.toThrow('caducado')
    expect(await recuperar()).toBeNull()
    expect(window.dispatchEvent).toHaveBeenCalledTimes(2)
  })

  it('envía argumentos por POST y propaga 409 y 403 sin cerrar una sesión válida', async () => {
    await iniciar()
    responder({}, 409)
    await expect(api('rpc/unirse', { p_id: 'p' })).rejects.toMatchObject({ status: 409 })
    expect(fetch.mock.calls[1][1].method).toBe('POST')
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ p_id: 'p' })
    responder({}, 403)
    await expect(api('casillas')).rejects.toThrow('permiso')
    expect(await token()).toBe('acceso')
    expect(window.dispatchEvent).not.toHaveBeenCalled()
  })

  it('admite RPC sin respuesta y detecta JSON inválido sin perder el estado HTTP', async () => {
    await iniciar()
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    expect(await api('rpc/unirse', { p_id: 'p' })).toBeNull()
    fetch.mockResolvedValueOnce(new Response('no es JSON'))
    await expect(api('perfiles')).rejects.toThrow('incorrecta')
    fetch.mockResolvedValueOnce(new Response('error', { status: 429 }))
    await expect(api('perfiles')).rejects.toThrow('Demasiados intentos')
  })
})

it('acepta el mismo alias para invitados distintos sin usarlo como correo de acceso', async () => {
  for (const nombre of ['Lola', 'Luis']) {
    responder(acceso)
    await entrarInvitado(nombre, '123@123.123')
    expect(await token()).toBe('acceso')
  }
  const [a, b] = fetch.mock.calls.map(([, envio]) => JSON.parse(envio.body))
  expect(a.data).toEqual({ nombre: 'Lola', alias: '123@123.123', matriz: true, invitado: true })
  expect(a.email).toMatch(/@example\.invalid$/)
  expect(a.email).not.toBe(b.email)
  expect(a.password).not.toBe(b.password)
})
