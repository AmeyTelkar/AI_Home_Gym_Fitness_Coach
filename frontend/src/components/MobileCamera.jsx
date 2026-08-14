import React, { useRef, useEffect, useCallback, useState } from 'react'
import useWebSocket from '../hooks/useWebSocket'

/**
 * MobileCamera — A mobile-optimized page that uses the phone's rear camera
 * to capture frames and send them to the backend via WebSocket.
 * The live analysis results are displayed on the laptop's Live Analysis page.
 */
export default function MobileCamera() {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const animRef = useRef(null)
  const lastSendRef = useRef(0)
  const { sendFrame, latestResult, isConnected } = useWebSocket()
  const [streaming, setStreaming] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)

  // Start rear camera
  useEffect(() => {
    let stream = null
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },  // Rear camera
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      })
      .then((s) => {
        stream = s
        if (videoRef.current) {
          videoRef.current.srcObject = s
          videoRef.current.play().catch(() => {})
          setCameraReady(true)
        }
      })
      .catch((err) => {
        console.error('Camera error:', err)
        alert('Could not access camera. Please allow camera permissions.')
      })

    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop())
    }
  }, [])

  // Capture + send loop
  const captureLoop = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (video && canvas && video.readyState >= 2 && streaming) {
      const ctx = canvas.getContext('2d')
      canvas.width = 640
      canvas.height = 480
      ctx.drawImage(video, 0, 0, 640, 480)

      if (Date.now() - lastSendRef.current >= 66) {
        const base64 = canvas.toDataURL('image/jpeg', 0.6).split(',')[1]
        sendFrame(base64)
        lastSendRef.current = Date.now()
      }
    }
    animRef.current = requestAnimationFrame(captureLoop)
  }, [streaming, sendFrame])

  useEffect(() => {
    animRef.current = requestAnimationFrame(captureLoop)
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current)
    }
  }, [captureLoop])

  const formScore = latestResult?.form_score
  const exClass = latestResult?.exercise_class

  return (
    <div style={{
      minHeight: '100vh', background: '#0a0a0a', color: '#f0f0f0',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: '12px', fontFamily: 'Inter, sans-serif',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12,
        width: '100%', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            width: 28, height: 28, borderRadius: 8,
            background: '#1D9E75', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            fontWeight: 800, fontSize: 14, color: '#fff',
          }}>K</div>
          <span style={{ fontWeight: 700, fontSize: 16 }}>KinetiX Camera</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%',
            background: isConnected ? '#1D9E75' : '#E24B4A',
          }} />
          <span style={{ fontSize: 11, color: '#888' }}>
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>

      {/* Camera preview */}
      <div style={{
        width: '100%', maxWidth: 480, borderRadius: 12,
        overflow: 'hidden', border: '2px solid #2e2e2e',
        position: 'relative', background: '#111',
      }}>
        <video
          ref={videoRef}
          autoPlay playsInline muted
          style={{ width: '100%', display: 'block' }}
        />
        {streaming && (
          <div style={{
            position: 'absolute', top: 8, left: 8, display: 'flex',
            alignItems: 'center', gap: 6,
          }}>
            <div style={{
              width: 10, height: 10, borderRadius: '50%',
              background: '#E24B4A', animation: 'pulse 1.5s infinite',
            }} />
            <span style={{
              fontSize: 11, fontWeight: 600, color: '#fff',
              background: 'rgba(0,0,0,0.5)', padding: '2px 8px', borderRadius: 4,
            }}>STREAMING TO LAPTOP</span>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Live feedback on phone */}
      {streaming && latestResult?.status === 'ok' && (
        <div style={{
          width: '100%', maxWidth: 480, marginTop: 12,
          display: 'flex', gap: 8, justifyContent: 'center',
        }}>
          {formScore != null && (
            <div style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e',
              borderRadius: 10, padding: '8px 16px', textAlign: 'center',
            }}>
              <div style={{
                fontSize: 28, fontWeight: 800, fontFamily: 'monospace',
                color: formScore > 80 ? '#1D9E75' : formScore > 60 ? '#BA7517' : '#E24B4A',
              }}>{Math.round(formScore)}</div>
              <div style={{ fontSize: 10, color: '#888', textTransform: 'uppercase' }}>Form</div>
            </div>
          )}
          {exClass && (
            <div style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e',
              borderRadius: 10, padding: '8px 16px', display: 'flex',
              alignItems: 'center',
            }}>
              <span style={{ fontSize: 13, color: '#1D9E75', fontWeight: 600 }}>
                {exClass.replace(/([A-Z])/g, ' $1').trim()}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Coaching cue on phone */}
      {streaming && latestResult?.coaching_cue && (
        <div style={{
          width: '100%', maxWidth: 480, marginTop: 8,
          background: '#1a1a1a', border: '1px solid #2e2e2e',
          borderRadius: 10, padding: '10px 14px', textAlign: 'center',
        }}>
          <span style={{ fontSize: 13, color: '#f0f0f0' }}>
            💡 {latestResult.coaching_cue}
          </span>
        </div>
      )}

      {/* Start/Stop button */}
      <button
        onClick={() => setStreaming(!streaming)}
        disabled={!cameraReady || !isConnected}
        style={{
          marginTop: 16, width: '100%', maxWidth: 480,
          padding: '14px 24px', borderRadius: 12, border: 'none',
          fontSize: 16, fontWeight: 700, cursor: 'pointer',
          background: streaming ? '#E24B4A' : '#1D9E75',
          color: '#fff',
          opacity: (!cameraReady || !isConnected) ? 0.5 : 1,
        }}
      >
        {streaming ? '■ Stop Streaming' : '▶ Start Streaming to Laptop'}
      </button>

      <p style={{ fontSize: 11, color: '#555', marginTop: 12, textAlign: 'center' }}>
        Point your phone camera at yourself while exercising.
        <br />View the analysis on your laptop at the Live Analysis page.
      </p>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  )
}
