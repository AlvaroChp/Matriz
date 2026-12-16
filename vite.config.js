import { defineConfig, loadEnv } from 'vite'

// Vite publica las variables VITE_ en el navegador. Detenemos el arranque
// y la construcción si alguien intenta usar una clave privada en el cliente.
export default defineConfig(({ mode }) => {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: clave } = loadEnv(mode, process.cwd())
  if (!url && !clave && process.env.VERCEL_ENV !== 'production') return {}
  let publica = clave?.startsWith('sb_publishable_')
  if (clave?.startsWith('eyJ')) {
    const datos = Buffer.from(clave.split('.')[1], 'base64url').toString()
    publica = JSON.parse(datos).role === 'anon'
  }
  if (!publica || !url || !/^https:\/\/[a-z\d.-]+\/?$/.test(url)) {
    throw new Error('Configura la URL HTTPS y una clave pública publishable o anon de Supabase.')
  }
  return {}
})
