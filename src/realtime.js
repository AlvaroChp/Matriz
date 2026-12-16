import { url, clave } from './config.js'
import { token } from './auth.js'

const LATIDO = 20000
const REINTENTO = 2000

// Protocolo Phoenix 1.0.0 de Supabase Realtime, con tramas JSON de texto.
export function suscribir(id, listo, recibir, desconectado) {
  const tema = 'realtime:partida-' + id
  const ruta = url.replace('https:', 'wss:') + '/realtime/v1/websocket?apikey=' + clave + '&vsn=1.0.0'
  let socket, reloj, reintento
  let cerrado = false

  function abrir() {
    const ws = new WebSocket(ruta)
    socket = ws
    let acceso, suscripcion, pendiente
    let numero = 0

    function enviar(event, payload, topic = tema) {
      const ref = String(++numero)
      ws.send(JSON.stringify({ topic, event, payload, ref, join_ref: topic === tema ? '1' : null }))
      return ref
    }

    ws.onopen = async () => {
      try {
        acceso = await token()
        if (ws.readyState !== WebSocket.OPEN) return
        const filtro = { event: 'UPDATE', schema: 'public', table: 'partidas', filter: 'id=eq.' + id }
        enviar('phx_join', {
          access_token: acceso,
          config: {
            broadcast: { ack: false, self: false },
            presence: { enabled: false },
            postgres_changes: [filtro],
            private: false
          }
        })
      } catch {
        ws.close()
      }
    }

    reloj = setInterval(async () => {
      if (pendiente || suscripcion == null) return ws.close()
      try {
        pendiente = enviar('heartbeat', {}, 'phoenix')
        const nuevo = await token()
        if (acceso !== nuevo && ws.readyState === WebSocket.OPEN) {
          enviar('access_token', { access_token: nuevo })
          acceso = nuevo
        }
      } catch {
        ws.close()
      }
    }, LATIDO)

    ws.onmessage = ({ data }) => {
      try {
        const { topic, event, ref, payload } = JSON.parse(data)
        if (topic === 'phoenix' && ref === pendiente && payload.status === 'ok') {
          pendiente = null
          return
        }
        if (topic !== tema) return
        if (event === 'phx_error' || event === 'phx_close' || ['error', 'timeout'].includes(payload.status)) {
          ws.close()
        } else if (event === 'phx_reply' && ref === '1') {
          suscripcion = payload.response.postgres_changes[0].id
        } else if (event === 'system' && payload.extension === 'postgres_changes' && payload.status === 'ok') {
          listo()
        } else if (event === 'postgres_changes') {
          if (!payload.ids.includes(suscripcion) || payload.data.errors?.length) return ws.close()
          const registro = payload.data.record
          if (registro.id === id) recibir(registro)
        }
      } catch {
        ws.close()
      }
    }
    ws.onerror = () => ws.close()
    ws.onclose = () => {
      clearInterval(reloj)
      if (!cerrado) {
        desconectado()
        reintento = setTimeout(abrir, REINTENTO)
      }
    }
  }

  abrir()
  return () => {
    cerrado = true
    clearTimeout(reintento)
    clearInterval(reloj)
    socket.close()
  }
}
