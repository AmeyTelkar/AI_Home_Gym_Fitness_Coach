import React, { useRef, useEffect, useCallback } from 'react'

// ═══════════════════════════════════════════════
// FIX A — Compute the true video render rect
// ═══════════════════════════════════════════════
function getVideoRenderRect(videoElement, canvasElement) {
  const canvasW = canvasElement.width
  const canvasH = canvasElement.height
  const videoAR = videoElement.videoWidth / videoElement.videoHeight
  const canvasAR = canvasW / canvasH

  let drawW, drawH, drawX, drawY

  // objectFit: cover — video fills the entire container, cropping overflow
  if (videoAR > canvasAR) {
    // Video is wider — height fills, width overflows (cropped on sides)
    drawH = canvasH
    drawW = canvasH * videoAR
    drawX = (canvasW - drawW) / 2
    drawY = 0
  } else {
    // Video is taller — width fills, height overflows (cropped top/bottom)
    drawW = canvasW
    drawH = canvasW / videoAR
    drawX = 0
    drawY = (canvasH - drawH) / 2
  }

  return { drawX, drawY, drawW, drawH }
}

// ═══════════════════════════════════════════════
// FIX B — Complete skeleton drawing with rect mapping
// ═══════════════════════════════════════════════
function drawSkeleton(ctx, landmarks, jointRisk, canvas, videoElement) {
  if (!landmarks || landmarks.length < 33) return

  const rect = getVideoRenderRect(videoElement, canvas)

  function px(idx) {
    const lm = landmarks[idx]
    if (!lm || lm.visibility < 0.3) return null
    return {
      x: rect.drawX + lm.x * rect.drawW,
      y: rect.drawY + lm.y * rect.drawH
    }
  }

  function riskColor(jointName) {
    const risk = jointRisk?.[jointName] || 0
    if (risk < 0.3) return '#00FF88'
    if (risk < 0.6) return '#FFAA00'
    return '#FF3333'
  }

  const jointColorMap = {
    11: riskColor('left_shoulder'),
    12: riskColor('right_shoulder'),
    13: riskColor('left_elbow'),
    14: riskColor('right_elbow'),
    15: riskColor('left_elbow'),
    16: riskColor('right_elbow'),
    23: riskColor('left_hip'),
    24: riskColor('right_hip'),
    25: riskColor('left_knee'),
    26: riskColor('right_knee'),
    27: riskColor('left_ankle'),
    28: riskColor('right_ankle'),
    29: riskColor('left_ankle'),
    30: riskColor('right_ankle'),
    31: riskColor('left_ankle'),
    32: riskColor('right_ankle'),
  }

  const CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],
    [11,12],[11,23],[12,24],[23,24],
    [11,13],[13,15],[15,17],[15,19],[17,19],
    [12,14],[14,16],[16,18],[16,20],[18,20],
    [23,25],[25,27],[27,29],[29,31],[27,31],
    [24,26],[26,28],[28,30],[30,32],[28,32],
  ]

  ctx.save()
  ctx.lineWidth = 3
  ctx.lineCap = 'round'

  for (const [a, b] of CONNECTIONS) {
    const ptA = px(a)
    const ptB = px(b)
    if (!ptA || !ptB) continue

    const color = jointColorMap[b] || jointColorMap[a] || '#00FF88'
    ctx.strokeStyle = color
    ctx.globalAlpha = 0.85
    ctx.beginPath()
    ctx.moveTo(ptA.x, ptA.y)
    ctx.lineTo(ptB.x, ptB.y)
    ctx.stroke()
  }

  // Draw joint dots
  const KEY_JOINTS = new Set([11,12,13,14,23,24,25,26,27,28])
  for (let i = 0; i < 33; i++) {
    const pt = px(i)
    if (!pt) continue
    const color = jointColorMap[i] || '#00FF88'
    const radius = KEY_JOINTS.has(i) ? 6 : 4

    ctx.globalAlpha = 0.6
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, radius + 2, 0, Math.PI * 2)
    ctx.stroke()

    ctx.globalAlpha = 1.0
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // HIGH RISK joint labels — red warning badge
  if (jointRisk) {
    const riskLabels = {
      left_knee: 25, right_knee: 26,
      left_hip: 23, right_hip: 24,
      left_ankle: 27, right_ankle: 28,
      left_shoulder: 11, right_shoulder: 12,
    }
    for (const [jointName, lmIdx] of Object.entries(riskLabels)) {
      const risk = jointRisk[jointName] || 0
      if (risk < 0.6) continue
      const pt = px(lmIdx)
      if (!pt) continue

      ctx.globalAlpha = 1.0
      ctx.fillStyle = '#FF3333'
      const label = jointName.replace('_', ' ').toUpperCase()
      ctx.font = 'bold 11px Inter, sans-serif'
      const tw = ctx.measureText(label).width
      const bx = pt.x + 12, by = pt.y - 10
      ctx.fillRect(bx - 4, by - 13, tw + 8, 18)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(label, bx, by)

      ctx.strokeStyle = '#FF3333'
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.7
      ctx.beginPath()
      ctx.moveTo(pt.x + 6, pt.y)
      ctx.lineTo(bx - 4, by - 4)
      ctx.stroke()
    }
  }

  ctx.restore()
}

// ═══════════════════════════════════════════════
// FIX D — Lerp smoothing
// ═══════════════════════════════════════════════
const SMOOTH = 0.45

function smoothLandmarks(current, prev) {
  if (!prev || prev.length !== current.length) return current
  return current.map((lm, i) => ({
    x: prev[i].x + (lm.x - prev[i].x) * SMOOTH,
    y: prev[i].y + (lm.y - prev[i].y) * SMOOTH,
    z: lm.z,
    visibility: lm.visibility,
  }))
}

// Ghost skeleton connections
const GHOST_CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],
]

// ═══════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════
export default function WebcamFeed({
  isRecording,
  onFrame,
  containerStyle,
  latestResult,
  ghostLandmarks,
}) {
  const videoRef = useRef(null)
  const captureCanvasRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const animRef = useRef(null)
  const lastSendRef = useRef(0)
  const prevLandmarksRef = useRef(null)

  // Start webcam
  useEffect(() => {
    let stream = null
    navigator.mediaDevices
      .getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })
      .then((s) => {
        stream = s
        if (videoRef.current) {
          videoRef.current.srcObject = s
          videoRef.current.play().catch(() => {})
        }
      })
      .catch((err) => console.error('Webcam error:', err))
    return () => { if (stream) stream.getTracks().forEach((t) => t.stop()) }
  }, [])

  // ═══════════════════════════════════════════════
  // FIX C — ResizeObserver keeps overlay canvas in sync
  // ═══════════════════════════════════════════════
  useEffect(() => {
    const video = videoRef.current
    const overlay = overlayCanvasRef.current
    if (!video || !overlay) return

    function syncCanvas() {
      const rect = video.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      overlay.width = rect.width
      overlay.height = rect.height
      overlay.style.width = rect.width + 'px'
      overlay.style.height = rect.height + 'px'
    }

    syncCanvas()

    const ro = new ResizeObserver(syncCanvas)
    ro.observe(video)
    video.addEventListener('loadedmetadata', syncCanvas)

    return () => {
      ro.disconnect()
      video.removeEventListener('loadedmetadata', syncCanvas)
    }
  }, [])

  // Capture loop — 320×240 for AI inference (smaller = faster processing)
  const captureLoop = useCallback(() => {
    const video = videoRef.current
    const cap = captureCanvasRef.current
    if (video && cap && video.readyState >= 2) {
      const ctx = cap.getContext('2d')
      
      // Preserve aspect ratio while keeping max resolution at ~320x240 for performance
      const vw = video.videoWidth
      const vh = video.videoHeight
      const targetMax = 320
      
      let w = targetMax
      let h = Math.floor((targetMax / vw) * vh)
      if (h > targetMax) {
        h = targetMax
        w = Math.floor((targetMax / vh) * vw)
      }
      
      cap.width = w
      cap.height = h
      ctx.drawImage(video, 0, 0, w, h)
      
      if (isRecording && Date.now() - lastSendRef.current >= 100) {
        const base64 = cap.toDataURL('image/jpeg', 0.5).split(',')[1]
        onFrame?.(base64)
        lastSendRef.current = Date.now()
      }
    }
    animRef.current = requestAnimationFrame(captureLoop)
  }, [isRecording, onFrame])

  useEffect(() => {
    animRef.current = requestAnimationFrame(captureLoop)
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current) }
  }, [captureLoop])

  // ═══════════════════════════════════════════════
  // Draw skeleton overlay — uses rect-based mapping
  // ═══════════════════════════════════════════════
  useEffect(() => {
    const canvas = overlayCanvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    if (canvas.width < 10 || canvas.height < 10) return
    if (!video.videoWidth || !video.videoHeight) return

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (!latestResult || latestResult.status !== 'ok') return
    const rawLm = latestResult.landmarks
    if (!rawLm || rawLm.length < 33) return

    // FIX D: Lerp smooth
    const smoothed = smoothLandmarks(rawLm, prevLandmarksRef.current)
    prevLandmarksRef.current = smoothed

    // FIX A+B: Draw skeleton with rect-based coordinate mapping
    drawSkeleton(ctx, smoothed, latestResult.joint_risk, canvas, video)

    // Draw ghost skeleton (ideal form, dashed purple)
    if (ghostLandmarks) {
      const rect = getVideoRenderRect(video, canvas)
      ctx.save()
      ctx.setLineDash([6, 4])
      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(127,119,221,0.45)'
      ctx.lineCap = 'round'
      for (const [a, b] of GHOST_CONNECTIONS) {
        const ga = ghostLandmarks[a], gb = ghostLandmarks[b]
        if (!ga || !gb) continue
        ctx.beginPath()
        ctx.moveTo(rect.drawX + ga.x * rect.drawW, rect.drawY + ga.y * rect.drawH)
        ctx.lineTo(rect.drawX + gb.x * rect.drawW, rect.drawY + gb.y * rect.drawH)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.restore()
    }
  }, [latestResult, ghostLandmarks])

  return (
    <div style={{
      position: 'relative', overflow: 'hidden', borderRadius: 12,
      background: '#0f0f0f', ...containerStyle,
    }}>
      <video
        ref={videoRef}
        autoPlay playsInline muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />

      {/* Overlay canvas — ResizeObserver keeps it synced with video element */}
      <canvas
        ref={overlayCanvasRef}
        style={{
          position: 'absolute', top: 0, left: 0,
          pointerEvents: 'none',
        }}
      />

      {/* Hidden capture canvas — always 640×480 for AI inference */}
      <canvas ref={captureCanvasRef} className="hidden" />

      {/* Recording indicator */}
      {isRecording && (
        <div style={{
          position: 'absolute', top: 10, left: 10,
          display: 'flex', alignItems: 'center', gap: 6, zIndex: 10,
        }}>
          <div style={{
            width: 10, height: 10, borderRadius: '50%',
            background: '#E24B4A', animation: 'pulse 1.5s infinite',
          }} />
          <span style={{
            fontSize: 11, fontWeight: 600, color: '#fff',
            background: 'rgba(0,0,0,0.5)', padding: '2px 8px', borderRadius: 4,
          }}>LIVE</span>
        </div>
      )}
    </div>
  )
}
