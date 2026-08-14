import { useState, useRef, useEffect, useCallback } from 'react'

// Route WS through same origin so Vite proxy handles it for both desktop & mobile
const WS_URL  = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/analysis/nexus-live`
const EXERCISES = [
  { value:'BodyWeightSquats', label:'Body Weight Squats' },
  { value:'Lunges',           label:'Lunges'            },
  { value:'PushUps',          label:'Push Ups'          },
  { value:'PullUps',          label:'Pull Ups'          },
  { value:'Punch',            label:'Punch'             },
  { value:'Basketball',       label:'Basketball'        },
]

// All 33 MediaPipe pose connections
const POSE_CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],
  [23,25],[25,27],[27,29],[29,31],[27,31],
  [24,26],[26,28],[28,30],[30,32],[28,32],
  [15,17],[15,19],[17,19],[16,18],[16,20],[18,20],
]

// Joint index → risk key mapping for color coding
const JOINT_RISK_MAP = {
  11:'shoulder_left', 12:'shoulder_right',
  13:'elbow_left',    14:'elbow_right',
  23:'hip_left',      24:'hip_right',
  25:'knee_left',     26:'knee_right',
  27:'knee_left',     28:'knee_right',  // ankles colored by knee risk
}

function playGentleAlert() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(523, ctx.currentTime)
    osc.frequency.setValueAtTime(659, ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5)
    osc.connect(gain); gain.connect(ctx.destination)
    osc.start(); osc.stop(ctx.currentTime + 0.5)
  } catch(e) {}
}

function getVideoRenderRect(videoEl, canvasEl) {
  if (!videoEl.videoWidth || !videoEl.videoHeight)
    return { drawX:0, drawY:0, drawW:canvasEl.width, drawH:canvasEl.height }
  const vAR = videoEl.videoWidth / videoEl.videoHeight
  const cAR = canvasEl.width / canvasEl.height
  if (vAR > cAR) {
    const drawH = canvasEl.width / vAR
    return { drawX:0, drawY:(canvasEl.height - drawH)/2, drawW:canvasEl.width, drawH }
  } else {
    const drawW = canvasEl.height * vAR
    return { drawX:(canvasEl.width - drawW)/2, drawY:0, drawW, drawH:canvasEl.height }
  }
}

function drawSkeleton(ctx, landmarks, angles, canvasEl, videoEl) {
  if (!landmarks || landmarks.length < 33) return
  const rect = getVideoRenderRect(videoEl, canvasEl)

  function px(idx) {
    const lm = landmarks[idx]
    if (!lm || (lm.visibility !== undefined && lm.visibility < 0.3)) return null
    return { x: rect.drawX + lm.x * rect.drawW, y: rect.drawY + lm.y * rect.drawH }
  }

  function riskColor(idx) {
    const key = JOINT_RISK_MAP[idx]
    if (!key || !angles) return '#00FF88'
    // Color by angle deviation from ideal
    const angle = angles[key] || 180
    if (angle < 70)  return '#FF3333'   // very bent — high risk
    if (angle < 120) return '#FFAA00'   // moderate
    return '#00FF88'                     // extended — safe
  }

  ctx.save()
  ctx.lineWidth = 3
  ctx.lineCap   = 'round'

  // Draw bone connections
  for (const [a, b] of POSE_CONNECTIONS) {
    const ptA = px(a), ptB = px(b)
    if (!ptA || !ptB) continue
    const color = riskColor(b) || riskColor(a) || '#00FF88'
    ctx.strokeStyle   = color
    ctx.globalAlpha   = 0.85
    ctx.shadowColor   = color
    ctx.shadowBlur    = 4
    ctx.beginPath()
    ctx.moveTo(ptA.x, ptA.y)
    ctx.lineTo(ptB.x, ptB.y)
    ctx.stroke()
  }

  ctx.shadowBlur = 0

  // Draw joint dots with outer ring
  const KEY_JOINTS = new Set([11,12,13,14,23,24,25,26,27,28])
  for (let i = 0; i < 33; i++) {
    const pt = px(i)
    if (!pt) continue
    const color  = riskColor(i)
    const radius = KEY_JOINTS.has(i) ? 7 : 4

    // Outer ring
    ctx.globalAlpha   = 0.5
    ctx.strokeStyle   = color
    ctx.lineWidth     = 1.5
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, radius + 3, 0, Math.PI * 2)
    ctx.stroke()

    // Filled center dot
    ctx.globalAlpha   = 1.0
    ctx.fillStyle     = color
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // Draw angle text next to key joints
  const ANGLE_LABELS = [
    { idx:25, key:'knee_left',  label:'L' },
    { idx:26, key:'knee_right', label:'R' },
    { idx:23, key:'hip_left',   label:'H' },
  ]
  ctx.globalAlpha = 0.9
  ctx.font = 'bold 12px Inter, monospace'
  for (const { idx, key, label } of ANGLE_LABELS) {
    const pt  = px(idx)
    const val = angles?.[key]
    if (!pt || !val) continue
    const color = val < 70 ? '#FF3333' : val < 120 ? '#FFAA00' : '#00FF88'
    ctx.fillStyle = '#000000'
    ctx.fillText(`${Math.round(val)}°`, pt.x + 9, pt.y - 5)
    ctx.fillStyle = color
    ctx.fillText(`${Math.round(val)}°`, pt.x + 8, pt.y - 6)
  }

  ctx.restore()
}

export default function NexusLivePage() {
  const [cameraMode,  setCameraMode]  = useState('webcam')
  const [exercise,    setExercise]    = useState('BodyWeightSquats')
  const [isRecording, setIsRecording] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [connStatus,  setConnStatus]  = useState('Disconnected')
  const [wsResult,    setWsResult]    = useState(null)
  const [repCount,    setRepCount]    = useState(0)
  const [state,       setState]       = useState('UP')
  const [formScore,   setFormScore]   = useState(null)
  const [formFeedback,setFormFeedback]= useState('Ready')
  const [alarms,      setAlarms]      = useState([])
  const [currentAlarm,setCurrentAlarm]= useState(null)
  const [suggestions, setSuggestions] = useState(null)
  const [jointVal,    setJointVal]    = useState(null)

  const videoRef      = useRef(null)
  const overlayRef    = useRef(null)
  const captureRef    = useRef(null)
  const wsRef         = useRef(null)
  const streamRef     = useRef(null)
  const sendTimerRef  = useRef(null)
  const retryCount    = useRef(0)
  const retryTimer    = useRef(null)
  const waitingReply  = useRef(false)

  // Voice coach state
  const prevStateRef  = useRef('UP')
  const prevCueRef    = useRef('')
  const lastSpokenRef = useRef(0)
  const VOICE_COOLDOWN = 3000  // ms

  function speak(text) {
    if (!text) return
    const now = Date.now()
    if (text === prevCueRef.current && now - lastSpokenRef.current < VOICE_COOLDOWN) return
    prevCueRef.current  = text
    lastSpokenRef.current = now
    try {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.rate  = 0.95
      u.pitch = 1.0
      u.volume = 0.9
      const voices = window.speechSynthesis.getVoices()
      const eng = voices.find(v => v.lang.startsWith('en'))
      if (eng) u.voice = eng
      window.speechSynthesis.speak(u)
    } catch(e) {}
  }

  // Process WebSocket result
  const handleResult = useCallback((data) => {
    if (data.type !== 'result') return

    setWsResult(data)
    setRepCount(data.rep_count || 0)
    setFormScore(data.form_score)
    if (data.suggestions) setSuggestions(data.suggestions)
    if (data.form_info?.feedback) setFormFeedback(data.form_info.feedback)

    // STATE CHANGE VOICE
    const newState = data.state
    if (newState !== prevStateRef.current) {
      if (newState === 'DOWN') {
        speak('Going down')
      } else if (newState === 'UP' && prevStateRef.current === 'DOWN') {
        speak(`Rep ${data.rep_count} complete`)
        setState('UP')
      }
      prevStateRef.current = newState
      setState(newState)
    }

    // FORM CUE VOICE (only when form changes or on alarm)
    if (data.form_info?.voice_cue && data.form_info.voice_cue !== 'Good form') {
      speak(data.form_info.voice_cue)
    }

    // ALARM + GENTLE SOUND
    if (data.trigger_alarm && data.form_info?.feedback) {
      playGentleAlert()
      const alarm = {
        message:     data.form_info.feedback,
        correctives: data.form_info.correctives || [],
        time:        Date.now(),
      }
      setCurrentAlarm(alarm)
      setAlarms(prev => {
        // Deduplicate — don't add same message twice in a row
        if (prev[0]?.message === alarm.message) return prev
        return [alarm, ...prev.slice(0, 4)]
      })
      setTimeout(() => setCurrentAlarm(null), 4000)
    }

    if (data.joint_val !== undefined) setJointVal(data.joint_val)

    // Draw skeleton on overlay canvas
    if (data.landmarks && overlayRef.current && videoRef.current) {
      const ctx = overlayRef.current.getContext('2d')
      ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height)
      drawSkeleton(ctx, data.landmarks, data.angles, overlayRef.current, videoRef.current)
    }
  }, [])

  // WebSocket connect with exponential backoff
  const connectWS = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const attempt = retryCount.current + 1
    setConnStatus(attempt > 1 ? `Reconnecting (${attempt}/10)...` : 'Connecting...')

    const ws = new WebSocket(WS_URL)

    ws.onopen = () => {
      setIsConnected(true)
      setConnStatus('Connected')
      retryCount.current = 0
    }

    ws.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data)
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type:'pong' }))
          return
        }
        if (data.type === 'busy') {
          waitingReply.current = false
          return
        }
        waitingReply.current = false
        handleResult(data)
      } catch(e) {}
    }

    ws.onclose = () => {
      setIsConnected(false)
      waitingReply.current = false
      if (retryCount.current < 10) {
        const delay = Math.min(2000 * Math.pow(2, retryCount.current), 16000)
        retryCount.current++
        setConnStatus(`Reconnecting in ${Math.round(delay/1000)}s...`)
        retryTimer.current = setTimeout(connectWS, delay)
      } else {
        setConnStatus('Connection failed — refresh page')
      }
    }

    ws.onerror = () => {}
    wsRef.current = ws
  }, [handleResult])

  // ResizeObserver — keep overlay canvas in sync with video element
  useEffect(() => {
    const video   = videoRef.current
    const overlay = overlayRef.current
    if (!video || !overlay) return

    const sync = () => {
      const rect = video.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        overlay.width        = rect.width
        overlay.height       = rect.height
        overlay.style.width  = rect.width  + 'px'
        overlay.style.height = rect.height + 'px'
      }
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(video)
    video.addEventListener('loadedmetadata', sync)
    return () => { ro.disconnect(); video.removeEventListener('loadedmetadata', sync) }
  }, [])

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width:640, height:480, facingMode:'user' }
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch(e) { alert('Camera error: ' + e.message) }
  }

  const startPhoneCamera = async () => {
    try {
      // Use rear-facing camera on phone
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width:640, height:480, facingMode: { ideal:'environment' } }
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch(e) {
      // Fallback to any available camera
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
      } catch(e2) { alert('Camera error: ' + e2.message) }
    }
  }

  // Frame sending with backpressure — only send when previous reply received
  const startSending = () => {
    if (sendTimerRef.current) clearInterval(sendTimerRef.current)
    waitingReply.current = false

    sendTimerRef.current = setInterval(() => {
      if (!videoRef.current || !captureRef.current) return
      if (wsRef.current?.readyState !== WebSocket.OPEN) return
      if (waitingReply.current) return  // backpressure

      const ctx = captureRef.current.getContext('2d')
      captureRef.current.width  = 640
      captureRef.current.height = 480
      ctx.drawImage(videoRef.current, 0, 0, 640, 480)
      const b64 = captureRef.current.toDataURL('image/jpeg', 0.7).split(',')[1]
      wsRef.current.send(JSON.stringify({ frame:b64, exercise }))
      waitingReply.current = true
    }, 100)  // attempt every 100ms but backpressure limits actual rate
  }

  const handleStart = async () => {
    connectWS()
    if (cameraMode === 'phone') {
      await startPhoneCamera()
    } else {
      await startWebcam()
    }
    setRepCount(0); setState('UP'); setAlarms([])
    setTimeout(() => { startSending(); setIsRecording(true) }, 800)
  }

  const handleStop = () => {
    clearInterval(sendTimerRef.current)
    setIsRecording(false)
    waitingReply.current = false
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop())
    window.speechSynthesis.cancel()
  }

  useEffect(() => () => {
    handleStop()
    clearTimeout(retryTimer.current)
    wsRef.current?.close()
  }, [])

  const cs = { background:'#111', border:'1px solid #1e1e1e', borderRadius:'10px', padding:'14px' }

  const stateColor = state === 'DOWN' ? '#FF6B6B' : '#00FF88'

  return (
    <div style={{ color:'#fff', padding:'20px', maxWidth:'1200px', margin:'0 auto', fontFamily:'Inter, sans-serif' }}>


      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'20px' }}>

        <h2 style={{ margin:0, color:'#00FF88', display:'flex', alignItems:'center', gap:'10px' }}>
          <span style={{ background:'#00FF88', color:'#000', padding:'2px 8px', borderRadius:'4px', fontSize:'14px' }}>LIVE</span>
          NEXUS AI — LIVE ANALYSIS
        </h2>

        <div style={{ display:'flex', alignItems:'center', gap:'8px', color:isConnected ? '#00FF88' : '#888' }}>
          ● {connStatus}
        </div>
      </div>


      {/* Alarm banner */}
      {currentAlarm && (
        <div style={{
          background: 'rgba(255, 51, 51, 0.1)', border: '1px solid #FF3333',
          padding: '15px', borderRadius: '8px', marginBottom: '20px',
          animation: 'pulse 1s infinite alternate'
        }}>
          <h4 style={{ color:'#FF3333', margin:'0 0 10px 0' }}>
            ⚠ {currentAlarm.message}
          </h4>
          {currentAlarm.correctives?.[0] && (
            <div style={{ color:'#FFAA00', fontSize:'14px' }}>
              Fix: {currentAlarm.correctives[0]}
            </div>
          )}
        </div>
      )}

      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr', gap:'20px' }}>


        {/* LEFT — camera + controls */}
        <div style={{ ...cs, display:'flex', flexDirection:'column', gap:'15px' }}>

          {/* Controls */}
          <div style={{ display:'flex', gap:'15px', flexWrap:'wrap' }}>

            <div style={{ flex:1, display:'flex', gap:'10px' }}>
              <select style={{ padding:'8px', background:'#222', color:'#fff', border:'1px solid #333', borderRadius:'6px' }}
                      value={cameraMode} onChange={e => setCameraMode(e.target.value)} disabled={isRecording}>
                <option value="webcam">CAMERA</option>
                <option value="phone">Phone Camera</option>
              </select>

              <select style={{ flex:1, padding:'8px', background:'#222', color:'#fff', border:'1px solid #333', borderRadius:'6px' }}
                      value={exercise} onChange={e => setExercise(e.target.value)} disabled={isRecording}>
                {EXERCISES.map(ex => <option key={ex.value} value={ex.value}>{ex.label}</option>)}
              </select>
            </div>

            <button onClick={isRecording ? handleStop : handleStart}
                    style={{
                      background: isRecording ? '#FF3333' : '#00FF88',
                      color: isRecording ? '#fff' : '#000',
                      border: 'none', padding: '8px 20px', borderRadius: '6px',
                      fontWeight: 'bold', cursor: 'pointer', minWidth: '160px'
                    }}>
              {isRecording ? '⏹ Stop Session' : '▶ Start Live Analysis'}
            </button>
          </div>


          {/* Video + skeleton overlay */}
          <div style={{ position:'relative', backgroundColor:'#000', borderRadius:'8px', overflow:'hidden', minHeight:'400px' }}>
            <video ref={videoRef} style={{ width:'100%', display:'block', objectFit:'contain' }} playsInline muted />
            <canvas ref={overlayRef} style={{ position:'absolute', top:0, left:0, pointerEvents:'none' }} />
          </div>
          {/* Hidden canvas for frame capture & sending to backend */}
          <canvas ref={captureRef} style={{ display:'none' }} />

        </div>


        {/* RIGHT — stats + feedback */}
        <div style={{ display:'flex', flexDirection:'column', gap:'15px' }}>

          {/* Live stat cards */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:'10px' }}>
            {[
              { label:'REPS',  value:repCount,                    color:'#00FF88' },
              { label:'STATE', value:state,                       color:stateColor },
              { label:'FORM',  value:formScore?`${formScore}%`:'--', color:'#00FFFF' },
            ].map(c => (
              <div key={c.label} style={{ background:'#111', border:'1px solid #222', borderRadius:'8px', padding:'15px', textAlign:'center' }}>
                <div style={{ fontSize:'12px', color:'#888', marginBottom:'5px' }}>{c.label}</div>
                <div style={{ fontSize:'24px', fontWeight:'bold', color:c.color }}>{c.value}</div>
              </div>
            ))}
          </div>


          {/* Live joint angle bars */}
          {wsResult?.angles && (
            <div style={cs}>
              <h4 style={{ margin:'0 0 15px 0', color:'#aaa', fontSize:'12px', letterSpacing:'1px' }}>LIVE JOINT ANGLES</h4>
              {[
                ['knee_left',  'L Knee'],
                ['knee_right', 'R Knee'],
                ['hip_left',   'L Hip'],
                ['elbow_left', 'L Elbow'],
              ].map(([k, label]) => {
                const val = wsResult.angles[k] || 0
                const pct = Math.min(100, (val/180)*100)
                const color = val < 70 ? '#FF3333' : val < 120 ? '#FFAA00' : '#00FF88'
                return (
                  <div key={k} style={{ marginBottom:'10px' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'12px', marginBottom:'4px', color:'#ccc' }}>
                      <span>{label}</span>
                      <span style={{ color }}>{Math.round(val)}°</span>
                    </div>
                    <div style={{ height:'4px', background:'#222', borderRadius:'2px', overflow:'hidden' }}>
                      <div style={{ height:'100%', width:`${pct}%`, background:color, transition:'width 0.1s ease-out' }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Form coaching */}
          {wsResult?.form_info && (
            <div style={cs}>
              <h4 style={{ margin:'0 0 10px 0', color:'#aaa', fontSize:'12px', letterSpacing:'1px' }}>LIVE COACHING</h4>
              <div style={{ color: wsResult.form_info.is_correct ? '#00FF88' : '#FFAA00', fontWeight:'bold', fontSize:'18px' }}>
                {wsResult.form_info.feedback}
              </div>
              {!wsResult.form_info.is_correct && wsResult.form_info.correctives?.[0] && (
                <div style={{ color:'#FF3333', marginTop:'8px', fontSize:'14px' }}>
                  → {wsResult.form_info.correctives[0]}
                </div>
              )}
            </div>
          )}

          {/* Smart suggestions */}
          {suggestions && (
            <div style={cs}>
              <h4 style={{ margin:'0 0 10px 0', color:'#aaa', fontSize:'12px', letterSpacing:'1px' }}>SMART SUGGESTIONS</h4>
              {[
                { icon:'💧', msg:suggestions.hydration,   color:'#378ADD' },
                { icon:'⚡', msg:suggestions.intensity,   color:'#FFAA00' },
                { icon:'✓',  msg:suggestions.continue_msg,color:'#1D9E75' },
              ].map((s,i) => (
                <div key={i} style={{ display:'flex', gap:'10px', alignItems:'flex-start', margin:'8px 0', fontSize:'13px', color:'#ccc' }}>
                  <span style={{ color:s.color }}>{s.icon}</span>
                  <span>{s.msg}</span>
                </div>
              ))}
            </div>
          )}

          {/* Alarm history */}
          {alarms.length > 0 && (
            <div style={cs}>
              <h4 style={{ margin:'0 0 10px 0', color:'#aaa', fontSize:'12px', letterSpacing:'1px' }}>ALARM HISTORY</h4>
              {alarms.map((a,i) => (
                <div key={i} style={{ padding:'8px 0', borderBottom:'1px solid #222', color: i===0 ? '#FF3333':'#888', fontSize:'13px' }}>
                  ⚠ {a.message}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  )
}

/* Add this to your global index.css or a style tag if you want the pulse animation
@keyframes pulse {
  0% { opacity: 0.8; box-shadow: 0 0 0 0 rgba(255, 51, 51, 0.4); }
  100% { opacity: 1; box-shadow: 0 0 0 10px rgba(255, 51, 51, 0); }
}
*/
