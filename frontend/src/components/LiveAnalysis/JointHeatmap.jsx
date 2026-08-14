import React from 'react'

const DISPLAYED_JOINTS = [
  { key: 'left_knee', label: 'L Knee' },
  { key: 'right_knee', label: 'R Knee' },
  { key: 'spine_lean', label: 'Spine' },
  { key: 'left_shoulder', label: 'L Shoulder' },
  { key: 'right_shoulder', label: 'R Shoulder' },
  { key: 'hip_hinge', label: 'Hip Hinge' },
]

function getBarColor(risk) {
  if (risk < 0.3) return '#1D9E75'
  if (risk < 0.6) return '#BA7517'
  return '#E24B4A'
}

export default function JointHeatmap({ jointRisk }) {
  if (!jointRisk) return null

  return (
    <div className="space-y-2.5">
      <h4 className="text-xs font-semibold text-text2 uppercase tracking-wider">
        Joint Risk
      </h4>
      {DISPLAYED_JOINTS.map(({ key, label }) => {
        const risk = jointRisk[key] || 0
        const pct = Math.min(risk * 100, 100)
        const color = getBarColor(risk)

        return (
          <div key={key} className="flex items-center gap-2">
            <span className="text-xs text-text2 w-[5.5rem] shrink-0 truncate">
              {label}
            </span>
            <div className="flex-1 h-1.5 bg-surface2 rounded-full overflow-hidden">
              <div
                className="risk-bar-fill h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  backgroundColor: color,
                }}
              />
            </div>
            <span
              className="text-[10px] font-mono w-8 text-right"
              style={{ color }}
            >
              {Math.round(pct)}%
            </span>
          </div>
        )
      })}
    </div>
  )
}
