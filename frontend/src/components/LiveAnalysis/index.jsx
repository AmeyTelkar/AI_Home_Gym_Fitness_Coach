import React, { useState, useCallback, useRef, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import useWebSocket from '../../hooks/useWebSocket'
import useVoiceCoach from '../../hooks/useVoiceCoach'
import WebcamFeed from './WebcamFeed'
import RepChart from './RepChart'
import FormTimeline from './FormTimeline'
import PoseViewer3D from '../PoseViewer3D'
import { saveSession } from '../../api/client'

// ── Skeleton constants ─────────────────────────
const POSE_CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [15,17],[15,19],[17,19],[16,18],[16,20],[18,20],
  [11,23],[12,24],[23,24],
  [23,25],[25,27],[27,29],[29,31],[27,31],
  [24,26],[26,28],[28,30],[30,32],[28,32],
]

const LANDMARK_TO_JOINT = {
  25: 'left_knee', 27: 'left_knee',
  26: 'right_knee', 28: 'right_knee',
  23: 'left_hip', 24: 'right_hip',
  13: 'left_elbow', 15: 'left_elbow',
  14: 'right_elbow', 16: 'right_elbow',
  11: 'left_shoulder', 12: 'right_shoulder',
  31: 'left_ankle', 32: 'right_ankle',
}

function riskColor(jointName, jointRisk) {
  if (!jointRisk || !jointName) return '#555'
  const risk = jointRisk[jointName] || 0
  if (risk > 0.6) return '#E24B4A'
  if (risk > 0.3) return '#BA7517'
  return '#1D9E75'
}

function getScoreColor(score) {
  if (score > 80) return '#1D9E75'
  if (score > 60) return '#BA7517'
  return '#E24B4A'
}

// ── Ideal poses for correct-form overlay ────────
const IDEAL_POSES = {
  BodyWeightSquats: {
    11:{x:0.42,y:0.38},12:{x:0.58,y:0.38},13:{x:0.36,y:0.52},14:{x:0.64,y:0.52},
    15:{x:0.32,y:0.65},16:{x:0.68,y:0.65},23:{x:0.42,y:0.62},24:{x:0.58,y:0.62},
    25:{x:0.38,y:0.78},26:{x:0.62,y:0.78},27:{x:0.36,y:0.92},28:{x:0.64,y:0.92},
  },
  Lunges: {
    11:{x:0.44,y:0.32},12:{x:0.56,y:0.32},13:{x:0.36,y:0.46},14:{x:0.64,y:0.46},
    15:{x:0.30,y:0.58},16:{x:0.70,y:0.58},23:{x:0.44,y:0.52},24:{x:0.56,y:0.52},
    25:{x:0.38,y:0.68},26:{x:0.62,y:0.68},27:{x:0.36,y:0.88},28:{x:0.72,y:0.82},
  },
  PullUps: {
    11:{x:0.42,y:0.30},12:{x:0.58,y:0.30},13:{x:0.34,y:0.18},14:{x:0.66,y:0.18},
    15:{x:0.30,y:0.08},16:{x:0.70,y:0.08},23:{x:0.44,y:0.52},24:{x:0.56,y:0.52},
    25:{x:0.44,y:0.70},26:{x:0.56,y:0.70},27:{x:0.44,y:0.88},28:{x:0.56,y:0.88},
  },
  PushUps: {
    11:{x:0.38,y:0.42},12:{x:0.62,y:0.42},13:{x:0.30,y:0.56},14:{x:0.70,y:0.56},
    15:{x:0.25,y:0.68},16:{x:0.75,y:0.68},23:{x:0.40,y:0.55},24:{x:0.60,y:0.55},
    25:{x:0.42,y:0.72},26:{x:0.58,y:0.72},27:{x:0.43,y:0.88},28:{x:0.57,y:0.88},
  },
  JumpingJack: {
    11:{x:0.38,y:0.35},12:{x:0.62,y:0.35},13:{x:0.22,y:0.22},14:{x:0.78,y:0.22},
    15:{x:0.10,y:0.10},16:{x:0.90,y:0.10},23:{x:0.42,y:0.56},24:{x:0.58,y:0.56},
    25:{x:0.34,y:0.74},26:{x:0.66,y:0.74},27:{x:0.28,y:0.90},28:{x:0.72,y:0.90},
  },
}

const GHOST_CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],
]

// Map error categories → joint landmark index for label positioning
const ERROR_JOINT_MAP = {
  insufficient_depth: 25, knee_overextended: 25, insufficient_lunge_depth: 25,
  hip_too_closed: 23, hips_not_back: 23, hip_flexor_tight: 23,
  excessive_forward_lean: 11, forward_lean: 11,
  elbow_flared: 13, insufficient_pull: 13, over_flexed: 14,
  shoulder_forward: 11, shoulder_too_wide: 12, shoulder_not_engaged: 11,
  hips_high: 23, hips_sagging: 23,
}

// ═══════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════
export default function LiveAnalysis() {
  const { exerciseType } = useParams()
  const { sendFrame, latestResult, isConnected } = useWebSocket()
  const { speak, mute, unmute, isMuted } = useVoiceCoach()

  const [isRecording, setIsRecording] = useState(false)
  const [sessionReps, setSessionReps] = useState([])
  const [repCount, setRepCount] = useState(0)
  const [showQR, setShowQR] = useState(false)
  const [formScoreHistory, setFormScoreHistory] = useState([])
  const [lanIp, setLanIp] = useState(null)

  // Auto-detect LAN IP for mobile QR code
  useEffect(() => {
    fetch('/api/network-info')
      .then(r => r.json())
      .then(d => { if (d.lan_ip && d.lan_ip !== '127.0.0.1') setLanIp(d.lan_ip) })
      .catch(() => {})
  }, [])
  const [is2DFullscreen, setIs2DFullscreen] = useState(false)
  const lastScoreRef = useRef(null)
  const sessionStartRef = useRef(null)

  // Ghost skeleton canvas
  const ghostCanvasRef = useRef(null)
  const containerRef = useRef(null)
  const [panelW, setPanelW] = useState(500)
  const panelH = Math.floor(panelW * 4 / 3)  // tall panels

  // ESC key to exit 2D fullscreen
  useEffect(() => {
    if (!is2DFullscreen) return
    const handleKey = (e) => { if (e.key === 'Escape') setIs2DFullscreen(false) }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [is2DFullscreen])

  // Voice coaching on new cues
  useEffect(() => {
    if (latestResult?.status === 'ok' && latestResult.coaching_cue) {
      speak(latestResult.coaching_cue)
    }
  }, [latestResult?.coaching_cue, speak])

  // Accumulate per-frame form scores for timeline
  useEffect(() => {
    if (!latestResult || latestResult.status !== 'ok') return
    const score = latestResult.form_score
    if (score != null) {
      setFormScoreHistory((prev) => [...prev.slice(-119), score])
    }
  }, [latestResult])

  // Rep detection: Rely strictly on backend angle-based RepCounter
  useEffect(() => {
    if (!latestResult || latestResult.status !== 'ok') return
    const score = latestResult.form_score
    if (latestResult.rep_done) {
      setRepCount((c) => c + 1)
      setSessionReps((reps) => [...reps, score !== null ? score : 50])
    }
  }, [latestResult])

  // ── Start / Stop handlers ──────────────────
  const handleStart = useCallback(() => {
    setIsRecording(true)
    setRepCount(0)
    setSessionReps([])
    setFormScoreHistory([])
    lastScoreRef.current = null
    sessionStartRef.current = Date.now()
  }, [])

  const handleStop = useCallback(async () => {
    setIsRecording(false)
    try {
      const duration = sessionStartRef.current
        ? (Date.now() - sessionStartRef.current) / 1000
        : 0
      if (sessionReps.length > 0) {
        try {
          await saveSession({
            user_id: 'demo_user',
            exercise_class: latestResult?.exercise_class || exerciseType || 'Unknown',
            duration_seconds: Math.round(duration),
            avg_form_score:
              sessionReps.reduce((a, b) => a + b, 0) / sessionReps.length,
            rep_count: repCount,
            reps: sessionReps.map((s, i) => ({
              rep_number: i + 1,
              form_score: s,
              joint_risk: latestResult?.joint_risk || {},
              error_categories: latestResult?.error_categories || [],
              timestamp: new Date().toISOString(),
            })),
            worst_joints: [],
            common_errors: latestResult?.error_categories || [],
            coaching_summary: latestResult?.coaching_cue || '',
          })
        } catch (e) {
          console.error('Failed to save session:', e)
        }
      }
    } catch (err) {
      console.error('Error in handleStop:', err)
    }
  }, [latestResult, sessionReps, repCount, exerciseType])

  const handleFrame = useCallback(
    (base64) => sendFrame(base64, exerciseType),
    [sendFrame, exerciseType]
  )

  // ── Store latest result in a ref for rAF access ──
  const latestResultRef = useRef(null)
  useEffect(() => {
    latestResultRef.current = latestResult
  }, [latestResult])

  // ── rAF-based ghost skeleton drawing (instant, no React lag) ──
  const ghostAnimRef = useRef(null)

  const drawGhostLoop = useCallback(() => {
    const canvas = ghostCanvasRef.current
    if (!canvas) {
      ghostAnimRef.current = requestAnimationFrame(drawGhostLoop)
      return
    }
    const ctx = canvas.getContext('2d')

    // Clear
    ctx.fillStyle = '#0f0f0f'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const result = latestResultRef.current
    const lm = result?.landmarks
    const jr = result?.joint_risk || {}
    const formScore = result?.form_score
    const exClass = result?.exercise_class

    if (!lm || lm.length < 33 || result?.status !== 'ok') {
      ctx.fillStyle = '#555'
      ctx.font = '13px Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(
        isRecording ? 'Waiting for pose...' : 'Press Start Session',
        canvas.width / 2, canvas.height / 2
      )
      ctx.textAlign = 'start'
      ghostAnimRef.current = requestAnimationFrame(drawGhostLoop)
      return
    }

    const w = canvas.width, h = canvas.height

    // ── Auto-fit: compute bounding box of visible body landmarks ──
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    let visCount = 0
    for (let i = 11; i <= 32; i++) {
      const pt = lm[i]
      if (!pt || (pt.visibility || 0) < 0.2) continue
      if (pt.x < minX) minX = pt.x
      if (pt.y < minY) minY = pt.y
      if (pt.x > maxX) maxX = pt.x
      if (pt.y > maxY) maxY = pt.y
      visCount++
    }

    // Fallback: if too few visible, use raw coords
    if (visCount < 4 || maxX - minX < 0.01 || maxY - minY < 0.01) {
      minX = 0; minY = 0; maxX = 1; maxY = 1
    }

    // Add padding (10% on each side)
    const pad = 0.1
    const bboxW = maxX - minX
    const bboxH = maxY - minY
    minX = Math.max(0, minX - bboxW * pad)
    minY = Math.max(0, minY - bboxH * pad)
    maxX = Math.min(1, maxX + bboxW * pad)
    maxY = Math.min(1, maxY + bboxH * pad)

    // Scale factor to fill canvas while preserving aspect ratio
    const scaleX = w / (maxX - minX)
    const scaleY = h / (maxY - minY)
    const scale = Math.min(scaleX, scaleY)
    const offsetX = (w - (maxX - minX) * scale) / 2
    const offsetY = (h - (maxY - minY) * scale) / 2

    // Transform function: normalized coords → canvas pixels
    const tx = (nx) => (nx - minX) * scale + offsetX
    const ty = (ny) => (ny - minY) * scale + offsetY

    // Draw connections
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (const [a, b] of POSE_CONNECTIONS) {
      const lmA = lm[a], lmB = lm[b]
      if (!lmA || !lmB) continue
      if ((lmA.visibility || 0) < 0.2 || (lmB.visibility || 0) < 0.2) continue
      const jn = LANDMARK_TO_JOINT[b] || LANDMARK_TO_JOINT[a] || null
      ctx.strokeStyle = jn ? riskColor(jn, jr) : '#555'
      ctx.beginPath()
      ctx.moveTo(tx(lmA.x), ty(lmA.y))
      ctx.lineTo(tx(lmB.x), ty(lmB.y))
      ctx.stroke()
    }

    // Draw joint dots
    for (let i = 11; i <= 32; i++) {
      const pt = lm[i]
      if (!pt || (pt.visibility || 0) < 0.2) continue
      const jn = LANDMARK_TO_JOINT[i] || null
      ctx.fillStyle = jn ? riskColor(jn, jr) : '#555'
      ctx.beginPath()
      ctx.arc(tx(pt.x), ty(pt.y), 6, 0, 2 * Math.PI)
      ctx.fill()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }

    // ── Ideal pose overlay (dashed purple) when errors exist ──
    const errors = result?.error_categories || []
    const idealPose = exClass ? IDEAL_POSES[exClass] : null
    if (idealPose && errors.length > 0) {
      ctx.save()
      ctx.setLineDash([6, 4])
      ctx.strokeStyle = '#7F77DD'
      ctx.lineWidth = 2
      ctx.globalAlpha = 0.5

      for (const [a, b] of GHOST_CONNECTIONS) {
        const pA = idealPose[a], pB = idealPose[b]
        if (!pA || !pB) continue
        ctx.beginPath()
        ctx.moveTo(pA.x * w, pA.y * h)
        ctx.lineTo(pB.x * w, pB.y * h)
        ctx.stroke()
      }

      // Ideal joint dots
      ctx.setLineDash([])
      ctx.fillStyle = '#AFA9EC'
      ctx.globalAlpha = 0.5
      for (const idx of Object.keys(idealPose)) {
        const pt = idealPose[idx]
        ctx.beginPath()
        ctx.arc(pt.x * w, pt.y * h, 4, 0, 2 * Math.PI)
        ctx.fill()
      }
      ctx.restore()

      // "Correct Form" label for ideal skeleton
      ctx.fillStyle = '#7F77DD'
      ctx.font = '10px Inter, sans-serif'
      ctx.globalAlpha = 0.7
      ctx.fillText('── Correct Form', 12, h - 28)
      ctx.globalAlpha = 1
    }

    // ── Error labels near problematic joints ──
    if (errors.length > 0 && lm) {
      ctx.font = 'bold 10px Inter, sans-serif'
      const drawnPositions = []
      for (const err of errors) {
        const jIdx = ERROR_JOINT_MAP[err]
        const pt = jIdx != null ? lm[jIdx] : null
        if (!pt || (pt.visibility || 0) < 0.2) continue
        const px = tx(pt.x)
        let py = ty(pt.y) - 14
        // Offset if overlapping with another label
        for (const pos of drawnPositions) {
          if (Math.abs(px - pos.x) < 60 && Math.abs(py - pos.y) < 14) py -= 14
        }
        drawnPositions.push({ x: px, y: py })

        const label = err.replace(/_/g, ' ')
        const tw = ctx.measureText(label).width
        // Background pill
        ctx.fillStyle = 'rgba(226,75,74,0.85)'
        ctx.beginPath()
        ctx.roundRect(px - 4, py - 9, tw + 8, 14, 3)
        ctx.fill()
        // Text
        ctx.fillStyle = '#fff'
        ctx.fillText(label, px, py + 2)
      }
    }

    // Form score
    if (formScore != null) {
      ctx.fillStyle = getScoreColor(formScore)
      ctx.font = 'bold 22px Inter, sans-serif'
      ctx.textAlign = 'start'
      ctx.fillText(`Form: ${Math.round(formScore)}`, 12, 30)
    }

    // Exercise class
    if (exClass) {
      ctx.fillStyle = '#ccc'
      ctx.font = '13px Inter, sans-serif'
      ctx.fillText(exClass.replace(/([A-Z])/g, ' $1').trim(), 12, 54)
    }

    // Legend
    ctx.fillStyle = '#444'
    ctx.font = '10px Inter, sans-serif'
    ctx.textAlign = 'end'
    ctx.fillText('🟢 Safe  🟡 Caution  🔴 Risk', w - 8, h - 10)
    ctx.textAlign = 'start'

    ghostAnimRef.current = requestAnimationFrame(drawGhostLoop)
  }, [isRecording])

  useEffect(() => {
    ghostAnimRef.current = requestAnimationFrame(drawGhostLoop)
    return () => {
      if (ghostAnimRef.current) cancelAnimationFrame(ghostAnimRef.current)
    }
  }, [drawGhostLoop])

  // ── Container resize ───────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width
        if (w > 0) {
          setPanelW(Math.max(280, Math.floor((w - 12) / 2)))
        }
      }
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  // Sync canvas size (responds to fullscreen toggle)
  useEffect(() => {
    const canvas = ghostCanvasRef.current
    if (!canvas) return
    if (is2DFullscreen) {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight - 40
    } else {
      canvas.width = panelW
      canvas.height = panelH
    }
  }, [panelW, panelH, is2DFullscreen])

  // Also handle window resize while in fullscreen
  useEffect(() => {
    if (!is2DFullscreen) return
    const handleResize = () => {
      const canvas = ghostCanvasRef.current
      if (canvas) {
        canvas.width = window.innerWidth
        canvas.height = window.innerHeight - 40
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [is2DFullscreen])

  // ═══════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════
  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 16,
      }}>
        <div>
          <Link to="/" className="text-text2 text-xs hover:text-primary transition-colors">
            ← Back to Exercises
          </Link>
          <h1 className="text-2xl font-bold mt-1">
            {exerciseType?.replace(/([A-Z])/g, ' $1').trim() || 'Live Analysis'}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Connection status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%',
              background: isConnected ? '#1D9E75' : '#E24B4A',
            }} />
            <span style={{ fontSize: 11, color: '#888' }}>
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          {/* Mute button */}
          <button
            onClick={isMuted ? unmute : mute}
            className="btn-outline text-xs px-3 py-1.5"
          >
            {isMuted ? '🔇 Unmute' : '🔊 Mute'}
          </button>
          {/* Mobile camera button */}
          <button
            onClick={() => setShowQR(!showQR)}
            style={{
              background: showQR ? '#1D9E75' : 'transparent',
              border: '1px solid #2e2e2e', borderRadius: 6,
              color: showQR ? '#fff' : '#888', fontSize: 12,
              padding: '4px 10px', cursor: 'pointer',
            }}
          >
            📱 Mobile Camera
          </button>
        </div>
      </div>

      {/* QR Code popup for mobile camera */}
      {showQR && (() => {
        const port = window.location.port || '5173'
        // Use auto-detected LAN IP, fallback to current hostname
        const qrHost = lanIp || window.location.hostname
        const proto = window.location.protocol === 'https:' ? 'https' : 'http'
        const mobileUrl = `${proto}://${qrHost}:${port}/camera`
        return (
        <div style={{
          background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
          padding: 16, marginBottom: 12, display: 'flex',
          alignItems: 'center', gap: 16, flexWrap: 'wrap',
        }}>
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(mobileUrl)}&bgcolor=1a1a1a&color=ffffff`}
            alt="QR Code"
            style={{ width: 120, height: 120, borderRadius: 8 }}
          />
          <div>
            <p style={{ fontSize: 14, fontWeight: 600, color: '#f0f0f0', marginBottom: 4 }}>
              Scan with your phone
            </p>
            <p style={{ fontSize: 12, color: '#888', marginBottom: 8, maxWidth: 280 }}>
              Make sure your phone is on the <b>same WiFi network</b> as this laptop.
              The phone&apos;s rear camera will stream to this dashboard.
            </p>
            <div style={{
              background: '#0f0f0f', border: '1px solid #2e2e2e', borderRadius: 6,
              padding: '6px 10px', fontSize: 11, color: '#1D9E75',
              fontFamily: 'monospace', wordBreak: 'break-all',
            }}>
              {mobileUrl}
            </div>
          </div>
        </div>
        )
      })()}

      {/* ── DUAL PANELS + SIDEBAR ─────────── */}
      <div style={{ display: 'flex', gap: 12 }}>

        {/* LEFT + RIGHT panels container */}
        <div ref={containerRef} style={{ flex: 1 }}>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            {/* LEFT — Original Webcam */}
            <div style={{ width: panelW }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6,
              }}>
                <span style={{
                  border: '1px solid #2e2e2e', color: '#888', borderRadius: 20,
                  padding: '3px 10px', fontSize: 11,
                }}>
                  {showQR ? 'Phone Feed' : 'Original Feed'}
                </span>
              </div>
              {showQR ? (
                <div style={{
                  width: panelW, height: panelH,
                  border: '1px solid #2e2e2e',
                  borderRadius: 12, background: '#0f0f0f',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  gap: 12,
                }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: '50%',
                    border: '3px solid #1D9E75', display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    animation: 'pulse 2s infinite',
                  }}>
                    <span style={{ fontSize: 24 }}>📱</span>
                  </div>
                  <p style={{ color: '#1D9E75', fontSize: 14, fontWeight: 600 }}>
                    Phone Camera Active
                  </p>
                  <p style={{ color: '#666', fontSize: 11, textAlign: 'center', maxWidth: 200 }}>
                    Receiving video from your phone's rear camera.
                    Start a session to see the skeleton overlay.
                  </p>
                </div>
              ) : (
                <WebcamFeed
                  isRecording={isRecording}
                  onFrame={handleFrame}
                  latestResult={latestResult}
                  ghostLandmarks={IDEAL_POSES[latestResult?.exercise_class || exerciseType]}
                  containerStyle={{
                    width: panelW, height: panelH,
                    border: '1px solid #2e2e2e',
                  }}
                />
              )}
            </div>

            {/* RIGHT — Ghost Skeleton (2D Mode) */}
            <div style={{
              ...(is2DFullscreen ? {
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                zIndex: 9999, background: '#0a0a0a',
                display: 'flex', flexDirection: 'column',
                padding: 0, width: '100vw', height: '100vh',
              } : { width: panelW }),
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                marginBottom: is2DFullscreen ? 0 : 6,
                padding: is2DFullscreen ? '10px 16px' : 0,
                background: is2DFullscreen ? '#111' : 'transparent',
              }}>
                <span style={{
                  border: '1px solid #7F77DD', color: '#AFA9EC', borderRadius: 20,
                  padding: '3px 10px', fontSize: 11,
                }}>
                  {is2DFullscreen ? '2D Fullscreen Mode' : 'Ghost Skeleton'}
                </span>
                <button
                  onClick={() => setIs2DFullscreen(!is2DFullscreen)}
                  style={{
                    marginLeft: 'auto',
                    background: is2DFullscreen ? '#FF3333' : 'rgba(127,119,221,0.2)',
                    border: is2DFullscreen ? '1px solid #FF3333' : '1px solid #7F77DD',
                    color: is2DFullscreen ? '#fff' : '#AFA9EC',
                    borderRadius: 6, padding: '4px 12px', fontSize: 11,
                    cursor: 'pointer', fontWeight: 600,
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.target.style.transform = 'scale(1.05)'
                    e.target.style.boxShadow = '0 0 12px rgba(127,119,221,0.4)'
                  }}
                  onMouseLeave={(e) => {
                    e.target.style.transform = 'scale(1)'
                    e.target.style.boxShadow = 'none'
                  }}
                >
                  {is2DFullscreen ? '✕ Exit Fullscreen' : '⛶ 2D Fullscreen'}
                </button>
                {is2DFullscreen && (
                  <span style={{ color: '#666', fontSize: 10 }}>Press ESC to exit</span>
                )}
              </div>
              <div style={{
                background: '#0f0f0f',
                border: is2DFullscreen ? 'none' : '1px solid #2e2e2e',
                borderRadius: is2DFullscreen ? 0 : 12,
                overflow: 'hidden',
                width: is2DFullscreen ? '100%' : panelW,
                height: is2DFullscreen ? 'calc(100vh - 40px)' : panelH,
                flex: is2DFullscreen ? 1 : undefined,
              }}>
                <canvas
                  ref={ghostCanvasRef}
                  width={is2DFullscreen ? window.innerWidth : panelW}
                  height={is2DFullscreen ? window.innerHeight - 40 : panelH}
                  style={{ width: '100%', height: '100%', display: 'block' }}
                />
              </div>
            </div>
          </div>

          {/* ── 3D Biomechanical Analysis ── */}
          {latestResult?.status === 'ok' && latestResult?.landmarks && (
            <div style={{ marginTop: 14 }}>
              <div style={{
                fontSize: 13, fontWeight: 500, color: '#f0f0f0', marginBottom: 8,
                display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <span style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: '#1D9E75', display: 'inline-block',
                }} />
                3D Biomechanical Analysis
                <span style={{
                  fontSize: 11, color: '#888', fontWeight: 400, marginLeft: 4,
                }}>
                  · Auto-rotating · Risk-colored joints
                </span>
              </div>
              <div style={{
                border: '1px solid #2e2e2e', borderRadius: 12,
                overflow: 'hidden', position: 'relative',
                height: 600, background: '#0d0d0d',
              }}>
                <PoseViewer3D
                  landmarks={latestResult.landmarks}
                  jointRisk={latestResult.joint_risk}
                  exerciseClass={latestResult.exercise_class}
                  frameIndex={repCount}
                  totalFrames={null}
                  currentFormScore={latestResult.form_score}
                />
              </div>
            </div>
          )}

          {/* ── Controls row below panels ─── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 16, marginTop: 14,
          }}>
            {!isRecording ? (
              <button
                onClick={handleStart}
                style={{
                  background: '#1D9E75', color: '#fff', border: 'none',
                  borderRadius: 10, padding: '10px 32px', fontSize: 14,
                  fontWeight: 700, cursor: 'pointer',
                }}
              >
                ▶ Start Session
              </button>
            ) : (
              <button
                onClick={handleStop}
                style={{
                  background: '#E24B4A', color: '#fff', border: 'none',
                  borderRadius: 10, padding: '10px 32px', fontSize: 14,
                  fontWeight: 700, cursor: 'pointer',
                }}
              >
                ■ Stop Session
              </button>
            )}

            {/* Rep counter inline */}
            <div style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 10,
              padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <span style={{ fontSize: 11, color: '#888', textTransform: 'uppercase' }}>Reps</span>
              <span style={{ fontSize: 24, fontWeight: 800, fontFamily: 'monospace', color: '#f0f0f0' }}>
                {repCount}
              </span>
            </div>

            {/* Live form score */}
            {latestResult?.status === 'ok' && latestResult.form_score != null && (
              <div style={{
                background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 10,
                padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <span style={{ fontSize: 11, color: '#888', textTransform: 'uppercase' }}>Form</span>
                <span style={{
                  fontSize: 24, fontWeight: 800, fontFamily: 'monospace',
                  color: getScoreColor(latestResult.form_score),
                }}>
                  {Math.round(latestResult.form_score)}
                </span>
              </div>
            )}

            {/* Exercise detected */}
            {latestResult?.exercise_class && latestResult.status === 'ok' && (
              <span style={{
                border: '1px solid rgba(29,158,117,0.3)', color: '#1D9E75',
                borderRadius: 20, padding: '6px 14px', fontSize: 12,
              }}>
                {latestResult.exercise_class.replace(/([A-Z])/g, ' $1').trim()}
              </span>
            )}
          </div>

          {/* ── Coaching cue ──────────────── */}
          {latestResult?.coaching_cue && latestResult.status === 'ok' && (
            <div style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
              padding: '10px 16px', marginTop: 12, textAlign: 'center',
            }}>
              <span style={{ fontSize: 13, color: '#f0f0f0' }}>
                💡 {latestResult.coaching_cue}
              </span>
            </div>
          )}

          {/* ── Form Score Timeline ────── */}
          {isRecording && formScoreHistory.length > 2 && (
            <div style={{ marginTop: 12 }}>
              <FormTimeline formScores={formScoreHistory} />
            </div>
          )}

          {/* ── Rep chart ────────────────── */}
          {sessionReps.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <RepChart repScores={sessionReps} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
