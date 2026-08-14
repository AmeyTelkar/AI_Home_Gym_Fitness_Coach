import { useState, useEffect, useRef, useCallback } from 'react'

export default function useWebSocket() {
  const [latestResult, setLatestResult] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const wsRef = useRef(null)
  const retryCount = useRef(0)
  const maxRetries = 10

  // Frame-dropping: track if backend is still processing the last frame
  const busyRef = useRef(false)

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    const url = `${protocol}//${host}/ws/live`

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      setIsConnected(true)
      retryCount.current = 0
      busyRef.current = false
      console.log('WebSocket connected')
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        // Handle keepalive ping from server
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }))
          return
        }
        if (data.type === 'result') {
          setLatestResult(data)
          // Backend finished processing — allow sending the next frame
          busyRef.current = false
        } else if (data.type === 'error') {
          console.error('Server returned error:', data.msg)
          busyRef.current = false
        } else {
          // Any other message, free the lock just in case
          busyRef.current = false
        }
      } catch (e) {
        console.error('WS parse error:', e)
        busyRef.current = false
      }
    }

    ws.onclose = () => {
      setIsConnected(false)
      busyRef.current = false
      console.log('WebSocket closed')
      if (retryCount.current < maxRetries) {
        retryCount.current++
        console.log(`Reconnecting (${retryCount.current}/${maxRetries})...`)
        // Increase delay slightly on later retries to span a wider startup window
        const delay = Math.min(2000 * retryCount.current, 5000)
        setTimeout(connect, delay)
      }
    }

    ws.onerror = (err) => {
      console.error('WebSocket error:', err)
      busyRef.current = false
    }
  }, [])

  useEffect(() => {
    connect()
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
    }
  }, [connect])

  const sendFrame = useCallback((base64, exercise) => {
    // Drop this frame if the backend hasn't responded to the last one yet
    if (busyRef.current) return
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      busyRef.current = true
      wsRef.current.send(JSON.stringify({ frame: base64, exercise }))
    }
  }, [])

  return { sendFrame, latestResult, isConnected }
}
