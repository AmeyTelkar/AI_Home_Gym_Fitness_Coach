import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { uploadVideo, saveSession, downloadSessionReport } from '../api/client'
import PoseViewer3D from './PoseViewer3D'
import JointRadar from './JointRadar'
import useVoiceCoach from '../hooks/useVoiceCoach'
import NexusResults from './NexusResults'
import axios from 'axios'

const EXERCISES = [
  'BodyWeightSquats',
  'Lunges',
  'PushUps',
  'PullUps',
]

function getScoreColor(score) {
  if (score > 80) return '#1D9E75'
  if (score > 60) return '#BA7517'
  return '#E24B4A'
}

// ── Skeleton constants (same as WebcamFeed) ────────
const POSE_CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [15,17],[15,19],[17,19],
  [16,18],[16,20],[18,20],
  [11,23],[12,24],[23,24],
  [23,25],[25,27],[27,29],[29,31],[27,31],
  [24,26],[26,28],[28,30],[30,32],[28,32],
]

const LANDMARK_TO_JOINT = {
  25: 'left_knee',  27: 'left_knee',
  26: 'right_knee', 28: 'right_knee',
  23: 'left_hip',   24: 'right_hip',
  13: 'left_elbow', 15: 'left_elbow',
  14: 'right_elbow',16: 'right_elbow',
  11: 'left_shoulder', 12: 'right_shoulder',
  31: 'left_ankle', 32: 'right_ankle',
}

function riskColor(jointName, jointRisk) {
  const risk = jointRisk?.[jointName] ?? 0
  if (risk > 0.6) return '#E24B4A'
  if (risk > 0.3) return '#BA7517'
  return '#1D9E75'
}

// ── Format seconds to mm:ss ────────
function fmtTime(s) {
  if (!s || !isFinite(s)) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

// ═══════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════
export default function VideoUpload() {
  const [searchParams] = useSearchParams()
  const preselected = searchParams.get('ex') || ''
  const { speak, mute, unmute, isMuted } = useVoiceCoach()

  // ── Upload form state ──
  const [file, setFile] = useState(null)
  const [exerciseType, setExerciseType] = useState(preselected)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState(null)

  // ── Player state ──
  const [analysisResult, setAnalysisResult] = useState(null)
  const [isPlayerMode, setIsPlayerMode] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [currentFrameIdx, setCurrentFrameIdx] = useState(0)
  const [videoUrl, setVideoUrl] = useState(null)
  const [videoCanPlay, setVideoCanPlay] = useState(true) // false = AVI/unsupported
  const [savedSessionId, setSavedSessionId] = useState(null)
  const [shareToast, setShareToast] = useState(false)
  const [reportLoading, setReportLoading] = useState(false)

  // ── Refs ──
  const fileInputRef = useRef(null)
  const dropRef = useRef(null)
  const videoRef = useRef(null)
  const ghostCanvasRef = useRef(null)
  const leftCanvasRef = useRef(null)
  const animFrameRef = useRef(null)
  const slideshowRef = useRef(null)
  const containerRef = useRef(null)
  const [panelDims, setPanelDims] = useState({ width: 640, height: 360 })
  const [is2DFullscreen, setIs2DFullscreen] = useState(false)
  const [selectedModel, setSelectedModel] = useState('kinetix')
  const [nexusResult, setNexusResult] = useState(null)

  // ESC key to exit 2D fullscreen
  useEffect(() => {
    if (!is2DFullscreen) return
    const handleKey = (e) => { if (e.key === 'Escape') setIs2DFullscreen(false) }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [is2DFullscreen])

  const frameResults = analysisResult?.frame_results || []
  const summary = analysisResult?.summary

  // ── Speak coaching cues during playback ──
  const lastSpokenCueRef = useRef('')
  useEffect(() => {
    if (!isPlayerMode || !isPlaying) return
    const frame = frameResults[currentFrameIdx]
    if (!frame?.coaching_cue) return
    if (frame.coaching_cue !== lastSpokenCueRef.current) {
      speak(frame.coaching_cue)
      lastSpokenCueRef.current = frame.coaching_cue
    }
  }, [currentFrameIdx, isPlaying, isPlayerMode, frameResults, speak])

  // ── File handling ────────────────────────────────
  const handleFileSelect = (f) => {
    if (f.size > 100 * 1024 * 1024) {
      setError('File too large — max 100MB')
      return
    }
    setFile(f)
    setError(null)
    setAnalysisResult(null)
    setIsPlayerMode(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const f = e.dataTransfer?.files?.[0]
    if (f) handleFileSelect(f)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  // ── Upload ──────────────────────────────────────
  const handleUpload = async () => {
    if (!file) return
    setIsUploading(true)
    setError(null)
    setUploadProgress(0)

    try {
      if (selectedModel === 'nexus') {
        // Nexus AI engine path
        const formData = new FormData()
        formData.append('file', file)
        const nexusUrl = `/api/analysis/nexus-upload-video?exercise=${encodeURIComponent(exerciseType || 'squat')}`
        const res = await axios.post(nexusUrl, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 600000,
          onUploadProgress: e => setUploadProgress(Math.round((e.loaded * 100) / (e.total || 1)))
        })
        setNexusResult(res.data)
        setIsPlayerMode(true)
      } else {
      // KinetiX TBAN path (existing, unchanged)
      const data = await uploadVideo(file, (pct) => setUploadProgress(pct), exerciseType)
      setAnalysisResult(data)

      // Use backend-converted MP4 URL if available (for AVI files),
      // otherwise use object URL (for MP4 uploads)
      const url = data?.video_url || URL.createObjectURL(file)
      console.log('[KinetiX] Video URL:', url, '| Backend video_url:', data?.video_url)
      setVideoUrl(url)
      setVideoCanPlay(true) // reset for fresh attempt
      setIsPlayerMode(true)

      // Persist to MongoDB for dashboard
      if (data?.summary) {
        const s = data.summary
        try {
          const result = await saveSession({
            user_id: 'demo_user',
            exercise_class: s.exercise_class || exerciseType || 'Upload',
            duration_seconds: Math.round((s.total_frames_analyzed || 0) / 30),
            avg_form_score: s.avg_form_score || 0,
            rep_count: s.rep_count || 0,
            reps: [],
            worst_joints: s.worst_joints || [],
            common_errors: s.common_errors || [],
            coaching_summary: s.coaching_summary || '',
          })
          if (result?.session_id) setSavedSessionId(result.session_id)
        } catch (dbErr) {
          console.error('Failed to save session:', dbErr)
        }
      }
    } // end else (KinetiX path)
    } catch (err) {
      setError(err.message || 'Upload failed — please try again')
    } finally {
      setIsUploading(false)
    }
  }

  // ── Back to upload ─────────────────────────────
  const handleBackToUpload = useCallback(() => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    if (videoRef.current) videoRef.current.pause()
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setIsPlayerMode(false)
    setAnalysisResult(null)
    setVideoUrl(null)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setCurrentFrameIdx(0)
    setFile(null)
  }, [videoUrl])

  // ── Cleanup on unmount ─────────────────────────
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      if (slideshowRef.current) clearInterval(slideshowRef.current)
      if (videoUrl) URL.revokeObjectURL(videoUrl)
    }
  }, [videoUrl])

  // ── Skeleton drawing ───────────────────────────
  const drawSkeletonFrame = useCallback((frameIdx) => {
    if (!frameResults.length) return
    const idx = Math.max(0, Math.min(frameIdx, frameResults.length - 1))
    const canvas = ghostCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { landmarks, joint_risk, form_score, exercise_class } = frameResults[idx] || {}

    // Clear
    ctx.fillStyle = '#0f0f0f'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    if (!landmarks || landmarks.length < 33) {
      ctx.fillStyle = '#888'
      ctx.font = '13px Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('No pose data for this frame', canvas.width / 2, canvas.height / 2)
      ctx.textAlign = 'start'
      return
    }

    const w = canvas.width
    const h = canvas.height

    // Draw connections
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (const [a, b] of POSE_CONNECTIONS) {
      const lmA = landmarks[a]
      const lmB = landmarks[b]
      if (!lmA || !lmB) continue
      if ((lmA.visibility || 0) < 0.3 || (lmB.visibility || 0) < 0.3) continue

      const jointName = LANDMARK_TO_JOINT[b] || LANDMARK_TO_JOINT[a] || null
      ctx.strokeStyle = jointName ? riskColor(jointName, joint_risk) : '#555'
      ctx.beginPath()
      ctx.moveTo(lmA.x * w, lmA.y * h)
      ctx.lineTo(lmB.x * w, lmB.y * h)
      ctx.stroke()
    }

    // Draw joint dots
    for (let i = 11; i <= 32; i++) {
      const lm = landmarks[i]
      if (!lm || (lm.visibility || 0) < 0.3) continue
      const jointName = LANDMARK_TO_JOINT[i] || null
      ctx.fillStyle = jointName ? riskColor(jointName, joint_risk) : '#555'
      ctx.beginPath()
      ctx.arc(lm.x * w, lm.y * h, 5, 0, 2 * Math.PI)
      ctx.fill()
    }

    // Per-frame form score
    if (form_score != null) {
      ctx.fillStyle = getScoreColor(form_score)
      ctx.font = 'bold 18px Inter, sans-serif'
      ctx.textAlign = 'start'
      ctx.fillText(`Form: ${Math.round(form_score)}`, 12, 28)
    }

    // Exercise class label
    if (exercise_class) {
      ctx.fillStyle = '#f0f0f0'
      ctx.font = '12px Inter, sans-serif'
      ctx.fillText(exercise_class.replace(/([A-Z])/g, ' $1').trim(), 12, 50)
    }

    // Frame counter
    ctx.fillStyle = '#555'
    ctx.font = '10px monospace'
    ctx.textAlign = 'end'
    ctx.fillText(`Frame ${idx + 1}/${frameResults.length}`, w - 8, 20)
    
    // Joint Risk Legend
    const legendX = w - 10
    let legendY = h - 60
    ctx.textAlign = 'end'
    
    ctx.fillStyle = '#E24B4A' // Red
    ctx.font = 'bold 11px Inter, sans-serif'
    ctx.fillText('High Risk (> 60% dev)', legendX, legendY)
    
    legendY += 18
    ctx.fillStyle = '#BA7517' // Orange
    ctx.fillText('Mod Risk (30-60%)', legendX, legendY)
    
    legendY += 18
    ctx.fillStyle = '#1D9E75' // Green
    ctx.fillText('Low Risk (< 30%)', legendX, legendY)
    
    ctx.textAlign = 'start'

    setCurrentFrameIdx(idx)
  }, [frameResults])

  // ── Draw left-panel skeleton (slideshow mode) ──
  const drawLeftSkeleton = useCallback((frameIdx) => {
    if (!frameResults.length) return
    const idx = Math.max(0, Math.min(frameIdx, frameResults.length - 1))
    const canvas = leftCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { landmarks, joint_risk, form_score, exercise_class } = frameResults[idx] || {}

    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    if (!landmarks || landmarks.length < 33) {
      ctx.fillStyle = '#555'
      ctx.font = '13px Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('No pose in this frame', canvas.width / 2, canvas.height / 2)
      ctx.textAlign = 'start'
      return
    }

    const w = canvas.width, h = canvas.height
    // Draw connections (thicker, brighter for left panel)
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    for (const [a, b] of POSE_CONNECTIONS) {
      const lmA = landmarks[a], lmB = landmarks[b]
      if (!lmA || !lmB) continue
      if ((lmA.visibility || 0) < 0.25 || (lmB.visibility || 0) < 0.25) continue
      const jn = LANDMARK_TO_JOINT[b] || LANDMARK_TO_JOINT[a] || null
      ctx.strokeStyle = jn ? riskColor(jn, joint_risk) : '#666'
      ctx.beginPath()
      ctx.moveTo(lmA.x * w, lmA.y * h)
      ctx.lineTo(lmB.x * w, lmB.y * h)
      ctx.stroke()
    }
    // Draw joint dots
    for (let i = 11; i <= 32; i++) {
      const lm = landmarks[i]
      if (!lm || (lm.visibility || 0) < 0.25) continue
      const jn = LANDMARK_TO_JOINT[i] || null
      ctx.fillStyle = jn ? riskColor(jn, joint_risk) : '#666'
      ctx.beginPath()
      ctx.arc(lm.x * w, lm.y * h, 6, 0, 2 * Math.PI)
      ctx.fill()
      // White ring
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    // Labels
    if (form_score != null) {
      ctx.fillStyle = getScoreColor(form_score)
      ctx.font = 'bold 20px Inter, sans-serif'
      ctx.textAlign = 'start'
      ctx.fillText(`Score: ${Math.round(form_score)}`, 12, 30)
    }
    if (exercise_class) {
      ctx.fillStyle = '#ccc'
      ctx.font = '13px Inter, sans-serif'
      ctx.fillText(exercise_class.replace(/([A-Z])/g, ' $1').trim(), 12, 52)
    }
    // Slideshow badge
    ctx.fillStyle = '#333'
    ctx.font = '10px Inter, sans-serif'
    ctx.textAlign = 'end'
    ctx.fillText('Slideshow Mode (AVI)', w - 8, h - 10)
    
    // Joint Risk Legend
    const legendX = w - 10
    let legendY = h - 80
    
    ctx.fillStyle = '#E24B4A' // Red
    ctx.font = 'bold 11px Inter, sans-serif'
    ctx.fillText('High Risk (> 60% dev)', legendX, legendY)
    
    legendY += 18
    ctx.fillStyle = '#BA7517' // Orange
    ctx.fillText('Mod Risk (30-60%)', legendX, legendY)
    
    legendY += 18
    ctx.fillStyle = '#1D9E75' // Green
    ctx.fillText('Low Risk (< 30%)', legendX, legendY)

    ctx.textAlign = 'start'
  }, [frameResults])

  // ── Playback engine (dual mode) ────────────────
  const renderLoop = useCallback(() => {
    const video = videoRef.current
    if (!video || video.paused || video.ended) {
      setIsPlaying(false)
      return
    }
    setCurrentTime(video.currentTime)
    if (frameResults.length > 0 && video.duration > 0) {
      const idx = Math.min(
        Math.floor((video.currentTime / video.duration) * frameResults.length),
        frameResults.length - 1
      )
      drawSkeletonFrame(idx)
      setCurrentFrameIdx(idx) // sync 3D viewer with video time
    }
    animFrameRef.current = requestAnimationFrame(renderLoop)
  }, [frameResults, drawSkeletonFrame])

  const startPlayback = useCallback(() => {
    if (videoCanPlay) {
      // MP4 mode: drive from video element
      const video = videoRef.current
      if (!video) return
      video.play()
      setIsPlaying(true)
      animFrameRef.current = requestAnimationFrame(renderLoop)
    } else {
      // AVI slideshow mode: step through frames with interval
      setIsPlaying(true)
      const fps = 10 // ~10 frames per second playback
      let idx = currentFrameIdx
      slideshowRef.current = setInterval(() => {
        idx++
        if (idx >= frameResults.length) {
          clearInterval(slideshowRef.current)
          setIsPlaying(false)
          return
        }
        setCurrentFrameIdx(idx)
        setCurrentTime(idx)
        drawSkeletonFrame(idx)
        drawLeftSkeleton(idx)
      }, 1000 / fps)
    }
  }, [videoCanPlay, renderLoop, currentFrameIdx, frameResults, drawSkeletonFrame, drawLeftSkeleton])

  const pausePlayback = useCallback(() => {
    if (videoCanPlay) {
      const video = videoRef.current
      if (video) video.pause()
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    } else {
      if (slideshowRef.current) clearInterval(slideshowRef.current)
    }
    setIsPlaying(false)
  }, [videoCanPlay])

  const seekTo = useCallback((val) => {
    if (videoCanPlay) {
      const video = videoRef.current
      if (!video) return
      video.currentTime = val
      setCurrentTime(val)
      if (frameResults.length > 0 && video.duration > 0) {
        const idx = Math.min(
          Math.floor((val / video.duration) * frameResults.length),
          frameResults.length - 1
        )
        setCurrentFrameIdx(idx) // sync 3D viewer with scrubber
        drawSkeletonFrame(idx)
      }
    } else {
      // Slideshow: val = frame index
      const idx = Math.max(0, Math.min(Math.round(val), frameResults.length - 1))
      setCurrentFrameIdx(idx)
      setCurrentTime(idx)
      drawSkeletonFrame(idx)
      drawLeftSkeleton(idx)
    }
  }, [videoCanPlay, frameResults, drawSkeletonFrame, drawLeftSkeleton])

  const restartPlayback = useCallback(() => seekTo(0), [seekTo])
  const seekToEnd = useCallback(() => {
    if (videoCanPlay) {
      if (videoRef.current) seekTo(videoRef.current.duration || 0)
    } else {
      seekTo(frameResults.length - 1)
    }
  }, [videoCanPlay, seekTo, frameResults])

  // ── Video events ───────────────────────────────
  const handleMetadataLoaded = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    console.log('[KinetiX] Video metadata loaded! Duration:', video.duration)
    setVideoCanPlay(true)
    setDuration(video.duration)
    if (frameResults.length > 0) drawSkeletonFrame(0)
  }, [frameResults, drawSkeletonFrame])

  const handleVideoError = useCallback((e) => {
    console.error('[KinetiX] Video error:', e, videoRef.current?.error)
    // AVI or unsupported format — switch to slideshow
    setVideoCanPlay(false)
    setDuration(frameResults.length)
    setCurrentTime(0)
    if (frameResults.length > 0) {
      drawSkeletonFrame(0)
      setTimeout(() => drawLeftSkeleton(0), 50)
    }
  }, [frameResults, drawSkeletonFrame, drawLeftSkeleton])

  // Fallback: if metadata doesn't load within a longer threshold, switch to slideshow
  // We skip this aggressive timeout specifically if the URL is a guaranteed backend MP4 
  // to avoid race conditions with Vite proxy buffering.
  useEffect(() => {
    if (!isPlayerMode || !videoCanPlay || !videoUrl) return
    if (typeof videoUrl === 'string' && videoUrl.startsWith('/static')) return
    
    const timer = setTimeout(() => {
      const video = videoRef.current
      if (video && (isNaN(video.duration) || video.duration === 0)) {
        console.warn('[KinetiX] Video metadata timeout — switching to slideshow')
        handleVideoError(null)
      }
    }, 8000)
    return () => clearTimeout(timer)
  }, [isPlayerMode, videoCanPlay, videoUrl, handleVideoError])

  const handleVideoEnded = useCallback(() => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    setIsPlaying(false)
    if (frameResults.length > 0) drawSkeletonFrame(frameResults.length - 1)
  }, [frameResults, drawSkeletonFrame])

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current
    if (video) setCurrentTime(video.currentTime)
  }, [])

  // ── Container resize observer ──────────────────
  useEffect(() => {
    if (!isPlayerMode || !containerRef.current) return
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width
        if (w > 0) {
          const panelW = Math.max(300, Math.floor((w - 12) / 2))
          const panelH = panelW
          setPanelDims({ width: panelW, height: panelH })
        }
      }
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [isPlayerMode])

  // ── Sync canvas size to panelDims and Fullscreen ──────────────
  useEffect(() => {
    const ghost = ghostCanvasRef.current
    if (ghost) {
      if (is2DFullscreen) {
        ghost.width = window.innerWidth
        ghost.height = window.innerHeight - 40
      } else {
        ghost.width = panelDims.width
        ghost.height = panelDims.height
      }
      if (frameResults.length > 0) drawSkeletonFrame(currentFrameIdx)
    }
    const left = leftCanvasRef.current
    if (left) {
      left.width = panelDims.width
      left.height = panelDims.height
      if (!videoCanPlay && frameResults.length > 0) drawLeftSkeleton(currentFrameIdx)
    }
  }, [panelDims, is2DFullscreen, frameResults, drawSkeletonFrame, drawLeftSkeleton, currentFrameIdx, videoCanPlay])

  // Also handle window resize while in fullscreen
  useEffect(() => {
    if (!is2DFullscreen) return
    const handleResize = () => {
      const ghost = ghostCanvasRef.current
      if (ghost) {
        ghost.width = window.innerWidth
        ghost.height = window.innerHeight - 40
        if (frameResults.length > 0) drawSkeletonFrame(currentFrameIdx)
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [is2DFullscreen, frameResults, drawSkeletonFrame, currentFrameIdx])

  // ═══════════════════════════════════════════════
  // RENDER — Upload Form (before analysis)
  // ═══════════════════════════════════════════════
  if (!isPlayerMode) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-bold mb-2 animate-fade-in">
          Upload <span className="text-primary">Exercise Video</span>
        </h1>
        <p className="text-text2 mb-8 animate-fade-in">
          Analyze your form from a recorded video
        </p>

        <div className="space-y-6 animate-slide-up">
          {/* Exercise selector */}
          <div>
            <label className="block text-xs text-text2 uppercase tracking-wider mb-2">
              Exercise Type {selectedModel === 'nexus' && <span className="text-[#FF3333] ml-1">*Required for Nexus</span>}
            </label>
            <select
              value={exerciseType}
              onChange={(e) => setExerciseType(e.target.value)}
              className="w-full bg-surface border border-border-dark rounded-xl px-4 py-3 text-text1 text-sm focus:border-primary focus:outline-none transition-colors"
              required={selectedModel === 'nexus'}
            >
              {selectedModel !== 'nexus' && <option value="">Auto-detect</option>}
              {selectedModel === 'nexus' && !exerciseType && <option value="" disabled>Select an exercise...</option>}
              {EXERCISES.map((ex) => (
                <option key={ex} value={ex}>
                  {ex.replace(/([A-Z])/g, ' $1').trim()}
                </option>
              ))}
            </select>
          </div>

          {/* ── Model selector (Nexus integration) ── */}
          <div>
            <label className="block text-xs text-text2 uppercase tracking-wider mb-2">
              Analysis Engine
            </label>
            <select
              value={selectedModel}
              onChange={(e) => { setSelectedModel(e.target.value); setAnalysisResult(null); setNexusResult(null) }}
              style={{
                width: '100%', background: '#1a1a1a',
                border: '1px solid #2e2e2e', borderRadius: '8px',
                color: '#f0f0f0', padding: '10px 14px',
                fontSize: '14px', cursor: 'pointer',
              }}
            >
              <option value="kinetix">KinetiX TBAN — Deep learning (recommended)</option>
              <option value="nexus">Nexus AI — MediaPipe + Random Forest</option>
            </select>
            <p style={{ fontSize: 11, color: '#666', marginTop: 6 }}>
              {selectedModel === 'kinetix'
                ? 'Conv1D + Attention network. Best accuracy on home exercises.'
                : 'MediaPipe PoseLandmarker + state machine. Detailed ROM and rep charts.'}
            </p>
          </div>

          {/* Drop zone */}
          <div
            ref={dropRef}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-border-dark rounded-2xl p-10 text-center cursor-pointer hover:border-primary/50 transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/avi,.avi,.mp4"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleFileSelect(f)
              }}
            />
            {file ? (
              <div>
                <div className="text-3xl mb-3">🎬</div>
                <p className="text-text1 font-medium">{file.name}</p>
                <p className="text-text2 text-xs mt-1">
                  {(file.size / (1024 * 1024)).toFixed(1)} MB
                </p>
              </div>
            ) : (
              <div>
                <div className="text-3xl mb-3">📁</div>
                <p className="text-text2 text-sm">
                  Drop your video here or click to browse
                </p>
                <p className="text-text2/60 text-xs mt-2">MP4 or AVI · Max 60 seconds</p>
              </div>
            )}
          </div>

          {/* Upload progress */}
          {isUploading && (
            <div>
              <div className="flex justify-between text-xs text-text2 mb-1">
                <span>Uploading & Analyzing...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 bg-surface2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-danger/10 border border-danger/30 rounded-xl px-4 py-3 animate-fade-in">
              <p className="text-danger text-sm">{error}</p>
              <button onClick={handleUpload} className="text-xs text-danger/80 underline mt-1">
                Retry
              </button>
            </div>
          )}

          {/* Upload button */}
          <button
            onClick={handleUpload}
            disabled={!file || isUploading || (selectedModel === 'nexus' && !exerciseType)}
            className="btn-primary w-full flex items-center justify-center gap-2"
          >
            {isUploading ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
                  <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Analyzing...
              </>
            ) : (
              (selectedModel === 'nexus' && !exerciseType) ? 'Select an exercise to analyze' : 'Upload & Analyze'
            )}
          </button>
        </div>
      </div>
    )
  }

  // ═══════════════════════════════════════════════
  // RENDER — Nexus AI Results (when Nexus engine selected)
  // ═══════════════════════════════════════════════
  if (selectedModel === 'nexus' && nexusResult) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-6 animate-fade-in">
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: 20,
        }}>
          <button
            onClick={handleBackToUpload}
            style={{
              background: 'none', border: '1px solid #2e2e2e', borderRadius: 8,
              color: '#888', fontSize: 13, padding: '6px 14px', cursor: 'pointer',
            }}
          >
            ← Back to Upload
          </button>
          <span style={{
            background: 'linear-gradient(135deg, #00FFFF22, #8B5CF622)',
            border: '1px solid #00FFFF44', borderRadius: 20,
            padding: '4px 14px', fontSize: 11, fontWeight: 600,
            color: '#00FFFF', letterSpacing: 1,
          }}>
            NEXUS AI ENGINE
          </span>
        </div>
        <NexusResults data={nexusResult} videoFile={file} />
      </div>
    )
  }

  // ═══════════════════════════════════════════════
  // RENDER — Dual-View Player (after analysis)
  // ═══════════════════════════════════════════════
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 animate-fade-in">
      {/* ── Header bar ────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 20,
      }}>
        <button
          onClick={handleBackToUpload}
          style={{
            background: 'none', border: '1px solid #2e2e2e', borderRadius: 8,
            color: '#888', fontSize: 13, padding: '6px 14px', cursor: 'pointer',
          }}
        >
          ← Back to Upload
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {summary?.exercise_class && (
            <span style={{
              border: '1px solid rgba(29,158,117,0.3)', color: '#1D9E75',
              borderRadius: 20, padding: '3px 12px', fontSize: 12,
            }}>
              {summary.exercise_class.replace(/([A-Z])/g, ' $1').trim()}
            </span>
          )}
          {summary?.avg_form_score != null && (
            <span style={{
              fontSize: 14, fontWeight: 800,
              color: getScoreColor(summary.avg_form_score),
            }}>
              Score: {Math.round(summary.avg_form_score)}
            </span>
          )}
        </div>
      </div>

      {/* ── Dual panels ───────────────────────── */}
      <div ref={containerRef} style={{
        display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap',
      }}>
        {/* LEFT — Original Video / Slideshow */}
        <div style={{ width: panelDims.width }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
          }}>
            <span style={{
              border: '1px solid #2e2e2e', color: '#888', borderRadius: 20,
              padding: '3px 10px', fontSize: 11,
            }}>
              {videoCanPlay ? 'Original Video' : 'Pose Replay'}
            </span>
            {!videoCanPlay && (
              <span style={{ fontSize: 10, color: '#BA7517' }}>
                ⚠ AVI format — showing skeleton slideshow
              </span>
            )}
          </div>
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            overflow: 'hidden', width: panelDims.width, height: panelDims.height,
          }}>
            {videoCanPlay ? (
              <video
                key={videoUrl}
                ref={videoRef}
                src={videoUrl}
                controls={false}
                muted={true}
                playsInline={true}
                onLoadedMetadata={handleMetadataLoaded}
                onError={handleVideoError}
                onEnded={handleVideoEnded}
                onTimeUpdate={handleTimeUpdate}
                style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#0f0f0f', display: videoCanPlay ? 'block' : 'none' }}
              />
            ) : (
              <canvas
                ref={leftCanvasRef}
                width={panelDims.width}
                height={panelDims.height}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />
            )}
          </div>
        </div>

        {/* RIGHT — Ghost Skeleton */}
        <div style={{
          ...(is2DFullscreen ? {
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            zIndex: 9999, background: '#0a0a0a',
            display: 'flex', flexDirection: 'column',
            padding: 0, width: '100vw', height: '100vh',
          } : { width: panelDims.width }),
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            marginBottom: is2DFullscreen ? 0 : 8,
            padding: is2DFullscreen ? '10px 16px' : 0,
            background: is2DFullscreen ? '#111' : 'transparent',
          }}>
            <span style={{
              border: '1px solid #7F77DD', color: '#AFA9EC', borderRadius: 20,
              padding: '3px 10px', fontSize: 11,
            }}>
              {is2DFullscreen ? '2D Fullscreen Mode' : 'Ghost Skeleton Analysis'}
            </span>
            <span style={{ fontSize: 10, color: '#888' }}>
              🟢 Safe &nbsp; 🟡 Caution &nbsp; 🔴 High Risk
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
            background: '#1a1a1a',
            border: is2DFullscreen ? 'none' : '1px solid #2e2e2e',
            borderRadius: is2DFullscreen ? 0 : 12,
            overflow: 'hidden',
            width: is2DFullscreen ? '100%' : panelDims.width,
            height: is2DFullscreen ? 'calc(100vh - 40px)' : panelDims.height,
            flex: is2DFullscreen ? 1 : undefined,
          }}>
            {frameResults.length > 0 ? (
              <canvas
                ref={ghostCanvasRef}
                width={is2DFullscreen ? window.innerWidth : panelDims.width}
                height={is2DFullscreen ? window.innerHeight - 40 : panelDims.height}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />
            ) : (
              <div style={{
                width: '100%', height: '100%', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                color: '#888', fontSize: 13,
              }}>
                No pose data available for skeleton replay
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Shared Playback Controls ──────────── */}
      <div style={{
        maxWidth: panelDims.width * 2 + 12, margin: '16px auto 0',
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12,
      }}>
        {/* Restart */}
        <button onClick={restartPlayback} style={ctrlBtnStyle} title="Restart">⏮</button>

        {/* Play / Pause */}
        <button
          onClick={isPlaying ? pausePlayback : startPlayback}
          style={{ ...ctrlBtnStyle, fontSize: 20, width: 40, height: 40 }}
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>

        {/* Skip to end */}
        <button onClick={seekToEnd} style={ctrlBtnStyle} title="End">⏭</button>

        {/* Scrubber */}
        <input
          type="range"
          min={0}
          max={videoCanPlay ? (duration || 1) : (frameResults.length - 1 || 1)}
          step={videoCanPlay ? 0.05 : 1}
          value={currentTime}
          onChange={(e) => seekTo(parseFloat(e.target.value))}
          style={{
            flex: 1, accentColor: '#1D9E75', cursor: 'pointer', height: 4,
          }}
        />

        {/* Time display */}
        <span style={{ fontSize: 12, color: '#888', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
          {videoCanPlay
            ? `${fmtTime(currentTime)} / ${fmtTime(duration)}`
            : `${Math.round(currentTime) + 1} / ${frameResults.length} frames`
          }
        </span>

        {/* Voice mute/unmute */}
        <button
          onClick={isMuted ? unmute : mute}
          style={{
            ...ctrlBtnStyle,
            fontSize: 14,
            color: isMuted ? '#888' : '#1D9E75',
          }}
          title={isMuted ? 'Unmute voice' : 'Mute voice'}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>
      </div>

      {/* ── ROW 2 — 3D Biomechanical Analysis ── */}
      {frameResults.length > 0 && (
        <div style={{
          maxWidth: panelDims.width * 2 + 12, margin: '16px auto 0',
        }}>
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
            height: 640, minHeight: 640, background: '#000000',
          }}>
            <PoseViewer3D
              landmarks={frameResults[currentFrameIdx]?.landmarks}
              jointRisk={frameResults[currentFrameIdx]?.joint_risk}
              exerciseClass={summary?.exercise_class}
              frameIndex={currentFrameIdx}
              totalFrames={frameResults.length}
              currentFormScore={
                frameResults[currentFrameIdx]?.form_score ??
                summary?.avg_form_score
              }
              nexusState={frameResults[currentFrameIdx]?.nexus_state}
              nexusReps={frameResults[currentFrameIdx]?.nexus_reps}
              nexusFeedback={frameResults[currentFrameIdx]?.nexus_feedback}
            />
          </div>
        </div>
      )}

      {/* ── 4-column stats row ────────────────── */}
      {summary && (
        <div style={{
          maxWidth: panelDims.width * 2 + 12, margin: '24px auto 0',
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12,
        }}>
          {[
            { label: 'Form Score', value: Math.round(summary.avg_form_score), color: getScoreColor(summary.avg_form_score) },
            { label: 'Exercise', value: (summary.exercise_class || '—').replace(/([A-Z])/g, ' $1').trim(), color: '#f0f0f0' },
            { label: 'Reps', value: summary.rep_count, color: '#f0f0f0' },
            { label: 'Frames', value: summary.total_frames_analyzed, color: '#f0f0f0' },
          ].map((item) => (
            <div key={item.label} style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
              padding: '16px 12px', textAlign: 'center',
            }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: item.color, fontVariantNumeric: 'tabular-nums' }}>
                {item.value}
              </div>
              <div style={{ fontSize: 10, color: '#888', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Risk Joints + Errors cards ─────────── */}
      {summary && (
        <div style={{
          maxWidth: panelDims.width * 2 + 12, margin: '16px auto 0',
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12,
        }}>
          {/* LEFT — Risk Joints + Radar */}
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            padding: 20,
          }}>
            <h4 style={{ fontSize: 11, color: '#888', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 14 }}>
              Highest Risk Joints
            </h4>
            {summary.worst_joints && summary.worst_joints.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {summary.worst_joints.map(([joint, risk]) => (
                  <div key={joint} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, color: '#888', width: 110, flexShrink: 0 }}>
                      {joint.replace(/_/g, ' ')}
                    </span>
                    <div style={{
                      flex: 1, height: 6, background: '#242424', borderRadius: 3, overflow: 'hidden',
                    }}>
                      <div style={{
                        width: `${Math.min(risk * 100, 100)}%`, height: '100%', borderRadius: 3,
                        background: getScoreColor(100 - risk * 100),
                        transition: 'width 0.3s ease',
                      }} />
                    </div>
                    <span style={{ fontSize: 10, color: '#888', fontFamily: 'monospace', width: 32, textAlign: 'right' }}>
                      {Math.round(risk * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#555', fontSize: 13 }}>No risk data available</p>
            )}
            {/* Joint Risk Radar Chart */}
            {frameResults.length > 0 && frameResults[currentFrameIdx]?.joint_risk && (
              <div style={{ marginTop: 16 }}>
                <JointRadar jointRisk={frameResults[currentFrameIdx].joint_risk} title="Joint Risk Radar" />
              </div>
            )}
          </div>

          {/* RIGHT — Common Errors */}
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            padding: 20,
          }}>
            <h4 style={{ fontSize: 11, color: '#888', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 14 }}>
              Common Errors
            </h4>
            {summary.common_errors && summary.common_errors.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {summary.common_errors.map(([errName, count]) => (
                  <span key={errName} style={{
                    border: '1px solid rgba(226,75,74,0.3)', color: '#E24B4A',
                    background: 'rgba(226,75,74,0.1)', borderRadius: 20,
                    padding: '4px 12px', fontSize: 12,
                  }}>
                    {errName.replace(/_/g, ' ')} ({count})
                  </span>
                ))}
              </div>
            ) : (
              <p style={{ color: '#555', fontSize: 13 }}>No errors detected</p>
            )}
            {summary.coaching_summary && (
              <div style={{
                background: '#242424', borderRadius: 12, padding: '12px 16px', marginTop: 14,
              }}>
                <p style={{ fontSize: 13, color: '#f0f0f0' }}>💡 {summary.coaching_summary}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CTA — Start Live Session ──────────── */}
      {summary && (
        <div style={{ maxWidth: panelDims.width * 2 + 12, margin: '20px auto 0' }}>
          {/* Export + Share row */}
          {savedSessionId && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                onClick={async () => {
                  setReportLoading(true)
                  try { await downloadSessionReport(savedSessionId) }
                  catch (e) { alert('Report download failed: ' + e.message) }
                  finally { setReportLoading(false) }
                }}
                disabled={reportLoading}
                style={{
                  flex: 1, background: '#1a1a1a', border: '1px solid #2e2e2e',
                  borderRadius: 10, color: '#f0f0f0', fontSize: 13, padding: '10px 16px',
                  cursor: 'pointer', transition: 'border-color 0.2s',
                  opacity: reportLoading ? 0.6 : 1,
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = '#1D9E75'}
                onMouseLeave={e => e.currentTarget.style.borderColor = '#2e2e2e'}
              >
                {reportLoading ? '⏳ Generating...' : '📄 Export Report'}
              </button>
              <button
                onClick={() => {
                  const url = `${window.location.origin}/report/${savedSessionId}`
                  navigator.clipboard.writeText(url).then(() => {
                    setShareToast(true)
                    setTimeout(() => setShareToast(false), 2000)
                  }).catch(() => {
                    prompt('Copy this link:', url)
                  })
                }}
                style={{
                  flex: 1, background: '#1a1a1a', border: '1px solid #2e2e2e',
                  borderRadius: 10, color: '#f0f0f0', fontSize: 13, padding: '10px 16px',
                  cursor: 'pointer', transition: 'border-color 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = '#1D9E75'}
                onMouseLeave={e => e.currentTarget.style.borderColor = '#2e2e2e'}
              >
                🔗 Share Report
              </button>
            </div>
          )}

          {/* Share toast */}
          {shareToast && (
            <div style={{
              background: '#1D9E75', color: '#fff', borderRadius: 8,
              padding: '8px 16px', fontSize: 12, textAlign: 'center',
              marginBottom: 12, animation: 'fadeIn 0.3s ease',
            }}>
              ✅ Link copied to clipboard!
            </div>
          )}

          <Link
            to={`/live/${summary.exercise_class || exerciseType || 'BodyWeightSquats'}`}
            className="btn-primary w-full text-center block"
          >
            Start Live Session →
          </Link>
        </div>
      )}
    </div>
  )
}

// ── Inline style for control buttons ──
const ctrlBtnStyle = {
  background: 'none', border: '1px solid #2e2e2e', borderRadius: 8,
  color: '#f0f0f0', fontSize: 16, width: 36, height: 36,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  cursor: 'pointer', flexShrink: 0,
}
