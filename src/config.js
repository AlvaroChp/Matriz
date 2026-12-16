export const url = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
export const clave = import.meta.env.VITE_SUPABASE_KEY
export const configurado = Boolean(url && clave)
