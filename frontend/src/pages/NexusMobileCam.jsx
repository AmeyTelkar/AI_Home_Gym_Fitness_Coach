import { useEffect, useRef, useState } from 'react'

export default function NexusMobileCam() {
  const videoRef  = useRef(null)
  const canvasRef = useRef(null)
  const wsRef     = useRef(null)
  const [status,   setStatus]   = useState('Connecting...')
  const [exercise, setExercise] = useState('BodyWeightSquats')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    // Phone rear camera
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: 640, height: 480 },
    }).then(stream => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
      setStatus('Camera active — streaming...')
    }).catch(e => setStatus('Camera error: ' + e.message))

    const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${wsProto}://${window.location.host}/api/analysis/nexus-live`)
    ws.onopen  = () => setStatus('✓ Streaming to KinetiX...')
    ws.onclose = () => setStatus('Disconnected')
    ws.onmessage = (msg) => {
      try {
        const d = JSON.parse(msg.data)
        if (d.type === 'ping') { ws.send(JSON.stringify({type:'pong'})); return }
        if (d.type === 'result') setFeedback(d.form_info?.feedback || '')
      } catch (e) {}
    }
    wsRef.current = ws

    const iv = setInterval(() => {
      if (!videoRef.current || !canvasRef.current) return
      if (ws.readyState !== WebSocket.OPEN) return
      const vw = videoRef.current.videoWidth
      const vh = videoRef.current.videoHeight
      const targetMax = 320
      let w = targetMax
      let h = Math.floor((targetMax / vw) * vh)
      if (h > targetMax) {
        h = targetMax
        w = Math.floor((targetMax / vh) * vw)
      }
      canvasRef.current.width  = w
      canvasRef.current.height = h
      ctx.drawImage(videoRef.current, 0, 0, w, h)
      const b64 = canvasRef.current.toDataURL('image/jpeg', 0.5).split(',')[1]
      ws.send(JSON.stringify({ frame: b64, exercise }))
    }, 125) // 8fps

    return () => {
      clearInterval(iv)
      ws.close()
    }
  }, [exercise])

  return (
    <div style={{
      minHeight: '100vh', background: '#0a0a0a',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: 16, fontFamily: 'Inter, sans-serif', color: '#f0f0f0',
    }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>
        <span style={{ color: '#00FFFF' }}>KINETIX</span> — MOBILE CAMERA
      </h2>
      <div style={{
        fontSize: 13, fontWeight: 600, marginBottom: 12,
        color: status.startsWith('✓') ? '#1D9E75' : '#FFAA00',
      }}>
        {status}
      </div>

      <select
        value={exercise}
        onChange={e => setExercise(e.target.value)}
        style={{
          marginBottom: 12, background: '#111', border: '1px solid #2e2e2e',
          color: '#f0f0f0', borderRadius: 8, padding: '8px 14px', fontSize: 13, width: '100%',
        }}
      >
        <option value="BodyWeightSquats">Body Weight Squats</option>
        <option value="Lunges">Lunges</option>
        <option value="PushUps">Push Ups</option>
        <option value="PullUps">Pull Ups</option>
        <option value="Punch">Punch</option>
        <option value="Basketball">Basketball</option>
      </select>

      <video
        ref={videoRef}
        muted
        playsInline
        style={{ width: '100%', maxWidth: 480, borderRadius: 10, background: '#000', display: 'block' }}
      />
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {feedback && (
        <div style={{
          marginTop: 12, padding: '10px 16px', borderRadius: 10,
          background: feedback === 'Good form' ? '#0d1a0d' : '#1a0505',
          border: `1px solid ${feedback === 'Good form' ? '#1D9E75' : '#FF3333'}`,
          color: feedback === 'Good form' ? '#00FF88' : '#FF6666',
          fontSize: 14, fontWeight: 700, width: '100%', textAlign: 'center',
        }}>
          {feedback}
        </div>
      )}
    </div>
  )
}
