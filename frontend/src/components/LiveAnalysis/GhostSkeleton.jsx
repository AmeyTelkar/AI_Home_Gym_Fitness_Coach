import { useEffect } from 'react'

/**
 * Ideal pose keypoints (normalized 0–1) for ghost skeleton overlay.
 * These represent textbook-correct form for each exercise.
 */
const IDEAL_POSES = {
  BodyWeightSquats: {
    11: { x: 0.42, y: 0.38 },
    12: { x: 0.58, y: 0.38 },
    13: { x: 0.36, y: 0.52 },
    14: { x: 0.64, y: 0.52 },
    15: { x: 0.32, y: 0.65 },
    16: { x: 0.68, y: 0.65 },
    23: { x: 0.42, y: 0.62 },
    24: { x: 0.58, y: 0.62 },
    25: { x: 0.38, y: 0.78 },
    26: { x: 0.62, y: 0.78 },
    27: { x: 0.36, y: 0.92 },
    28: { x: 0.64, y: 0.92 },
  },
  Lunges: {
    11: { x: 0.44, y: 0.32 },
    12: { x: 0.56, y: 0.32 },
    13: { x: 0.36, y: 0.46 },
    14: { x: 0.64, y: 0.46 },
    15: { x: 0.30, y: 0.58 },
    16: { x: 0.70, y: 0.58 },
    23: { x: 0.44, y: 0.52 },
    24: { x: 0.56, y: 0.52 },
    25: { x: 0.38, y: 0.68 },
    26: { x: 0.62, y: 0.68 },
    27: { x: 0.36, y: 0.88 },
    28: { x: 0.72, y: 0.82 },
  },
  PushUps: {
    11: { x: 0.38, y: 0.42 },
    12: { x: 0.62, y: 0.42 },
    13: { x: 0.30, y: 0.56 },
    14: { x: 0.70, y: 0.56 },
    15: { x: 0.25, y: 0.68 },
    16: { x: 0.75, y: 0.68 },
    23: { x: 0.40, y: 0.55 },
    24: { x: 0.60, y: 0.55 },
    25: { x: 0.42, y: 0.72 },
    26: { x: 0.58, y: 0.72 },
    27: { x: 0.43, y: 0.88 },
    28: { x: 0.57, y: 0.88 },
  },
  PullUps: {
    11: { x: 0.42, y: 0.30 },
    12: { x: 0.58, y: 0.30 },
    13: { x: 0.34, y: 0.18 },
    14: { x: 0.66, y: 0.18 },
    15: { x: 0.30, y: 0.08 },
    16: { x: 0.70, y: 0.08 },
    23: { x: 0.44, y: 0.52 },
    24: { x: 0.56, y: 0.52 },
    25: { x: 0.44, y: 0.70 },
    26: { x: 0.56, y: 0.70 },
    27: { x: 0.44, y: 0.88 },
    28: { x: 0.56, y: 0.88 },
  },
  JumpingJack: {
    11: { x: 0.38, y: 0.35 },
    12: { x: 0.62, y: 0.35 },
    13: { x: 0.22, y: 0.22 },
    14: { x: 0.78, y: 0.22 },
    15: { x: 0.10, y: 0.10 },
    16: { x: 0.90, y: 0.10 },
    23: { x: 0.42, y: 0.56 },
    24: { x: 0.58, y: 0.56 },
    25: { x: 0.34, y: 0.74 },
    26: { x: 0.66, y: 0.74 },
    27: { x: 0.28, y: 0.90 },
    28: { x: 0.72, y: 0.90 },
  },
  Basketball: {
    11: { x: 0.45, y: 0.4 }, 12: { x: 0.55, y: 0.4 },
    13: { x: 0.35, y: 0.5 }, 14: { x: 0.65, y: 0.5 },
    15: { x: 0.35, y: 0.65 }, 16: { x: 0.65, y: 0.65 },
    23: { x: 0.45, y: 0.6 }, 24: { x: 0.55, y: 0.6 },
    25: { x: 0.4, y: 0.75 }, 26: { x: 0.6, y: 0.75 },
    27: { x: 0.4, y: 0.9 }, 28: { x: 0.6, y: 0.9 },
  },
  Bowling: {
    11: { x: 0.45, y: 0.4 }, 12: { x: 0.55, y: 0.4 },
    13: { x: 0.35, y: 0.45 }, 14: { x: 0.65, y: 0.5 },
    15: { x: 0.3, y: 0.5 }, 16: { x: 0.7, y: 0.65 },
    23: { x: 0.45, y: 0.6 }, 24: { x: 0.55, y: 0.6 },
    25: { x: 0.4, y: 0.75 }, 26: { x: 0.65, y: 0.75 },
    27: { x: 0.35, y: 0.9 }, 28: { x: 0.7, y: 0.9 },
  },
  Punch: {
    11: { x: 0.4, y: 0.35 }, 12: { x: 0.6, y: 0.35 },
    13: { x: 0.3, y: 0.45 }, 14: { x: 0.75, y: 0.35 },
    15: { x: 0.4, y: 0.35 }, 16: { x: 0.9, y: 0.35 },
    23: { x: 0.45, y: 0.6 }, 24: { x: 0.55, y: 0.6 },
    25: { x: 0.4, y: 0.75 }, 26: { x: 0.6, y: 0.75 },
    27: { x: 0.35, y: 0.9 }, 28: { x: 0.65, y: 0.9 },
  },
}

const GHOST_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27],
  [24, 26], [26, 28],
]

export default function GhostSkeleton({
  canvasRef,
  exerciseClass,
  isActive,
  canvasWidth = 640,
  canvasHeight = 480,
}) {
  useEffect(() => {
    const canvas = canvasRef?.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (!isActive) return
    const pose = IDEAL_POSES[exerciseClass]
    if (!pose) return

    ctx.save()

    // Draw ghost connections (dashed purple lines)
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = '#7F77DD'
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.55

    for (const [a, b] of GHOST_CONNECTIONS) {
      if (!pose[a] || !pose[b]) continue
      const x1 = pose[a].x * canvasWidth
      const y1 = pose[a].y * canvasHeight
      const x2 = pose[b].x * canvasWidth
      const y2 = pose[b].y * canvasHeight
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }

    // Draw ghost joints (solid circles)
    ctx.setLineDash([])
    ctx.fillStyle = '#AFA9EC'
    ctx.globalAlpha = 0.65

    for (const idx of Object.keys(pose)) {
      const pt = pose[idx]
      const px = pt.x * canvasWidth
      const py = pt.y * canvasHeight
      ctx.beginPath()
      ctx.arc(px, py, 4, 0, 2 * Math.PI)
      ctx.fill()
    }

    ctx.restore()
  }, [canvasRef, exerciseClass, isActive, canvasWidth, canvasHeight])

  // This component doesn't render its own DOM — it draws on the shared canvas ref
  return null
}
