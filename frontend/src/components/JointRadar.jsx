import React, { useState, useEffect } from 'react'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Tooltip, Legend,
} from 'recharts'
import ChartErrorBoundary from './ChartErrorBoundary'

const JOINT_LABELS = {
  left_knee: 'L.Knee', right_knee: 'R.Knee',
  left_hip: 'L.Hip', right_hip: 'R.Hip',
  left_elbow: 'L.Elbow', right_elbow: 'R.Elbow',
  left_shoulder: 'L.Shoulder', right_shoulder: 'R.Shoulder',
  left_ankle: 'L.Ankle', right_ankle: 'R.Ankle',
  spine_lean: 'Spine', hip_hinge: 'Hip Hinge',
}

const JOINT_KEYS = Object.keys(JOINT_LABELS)

export default function JointRadar({ jointRisk, title = 'Joint Risk Profile' }) {
  const [animated, setAnimated] = useState(false)
  useEffect(() => { setAnimated(true) }, [])

  if (!jointRisk || Object.keys(jointRisk).length === 0) {
    return (
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: 20, textAlign: 'center',
      }}>
        <h4 style={{
          fontSize: 11, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 14,
        }}>
          {title}
        </h4>
        <div style={{
          height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#555', fontSize: 13,
        }}>
          No data yet — complete a session to see this chart
        </div>
      </div>
    )
  }

  const data = JOINT_KEYS.map((key) => ({
    joint: JOINT_LABELS[key],
    risk: Math.round((jointRisk[key] || 0) * 100),
    fullMark: 100,
  }))

  // Check if any joint exceeds danger threshold
  const hasDanger = JOINT_KEYS.some(k => (jointRisk[k] || 0) > 0.6)

  return (
    <ChartErrorBoundary height={260}>
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: '16px 12px 8px',
      }}>
        <h4 style={{
          fontSize: 11, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 8, paddingLeft: 4,
        }}>
          {title}
        </h4>
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
              <PolarGrid stroke="#2e2e2e" />
              <PolarAngleAxis
                dataKey="joint"
                tick={{ fill: '#aaa', fontSize: 9 }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tick={{ fill: '#555', fontSize: 8 }}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: '#1a1a1a', border: '1px solid #2e2e2e',
                  borderRadius: 8, color: '#f0f0f0', fontSize: 11,
                }}
                formatter={(v) => [`${v}%`, 'Risk']}
              />
              <Radar
                name="Risk"
                dataKey="risk"
                stroke={hasDanger ? '#E24B4A' : '#1D9E75'}
                fill={hasDanger ? '#E24B4A' : '#1D9E75'}
                fillOpacity={hasDanger ? 0.35 : 0.25}
                strokeWidth={2}
                isAnimationActive={animated}
                animationDuration={800}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartErrorBoundary>
  )
}
