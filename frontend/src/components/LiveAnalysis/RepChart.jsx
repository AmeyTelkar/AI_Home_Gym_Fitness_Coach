import React, { useState, useEffect } from 'react'
import {
  ComposedChart, Bar, Line, Cell, XAxis, YAxis, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import ChartErrorBoundary from '../ChartErrorBoundary'

function getBarColor(score) {
  if (score > 80) return '#1D9E75'
  if (score > 60) return '#BA7517'
  return '#E24B4A'
}

export default function RepChart({ repScores, repDetails }) {
  const [animated, setAnimated] = useState(false)
  useEffect(() => { setAnimated(true) }, [])

  if (!repScores || repScores.length === 0) {
    return (
      <div style={{
        height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#555', fontSize: 12, background: '#1a1a1a', borderRadius: 12,
        border: '1px solid #2e2e2e',
      }}>
        No rep data yet
      </div>
    )
  }

  const data = repScores.slice(-15).map((score, idx) => {
    const detail = repDetails?.[idx] || {}
    // Compute moving average
    const windowStart = Math.max(0, idx - 2)
    const windowSlice = repScores.slice(windowStart, idx + 1)
    const avg = windowSlice.reduce((a, b) => a + b, 0) / windowSlice.length

    return {
      rep: idx + 1,
      score: Math.round(score),
      avg: Math.round(avg),
      worstJoint: detail.worst_joint || '—',
      error: detail.primary_error || '—',
    }
  })

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload?.[0]) return null
    const d = payload[0].payload
    return (
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 8,
        padding: '8px 12px', fontSize: 11, color: '#f0f0f0',
      }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Rep {d.rep}</div>
        <div>Score: <span style={{ color: getBarColor(d.score), fontWeight: 600 }}>{d.score}</span></div>
        {d.worstJoint !== '—' && <div style={{ color: '#888' }}>Worst: {d.worstJoint.replace(/_/g, ' ')}</div>}
        {d.error !== '—' && <div style={{ color: '#E24B4A' }}>{d.error.replace(/_/g, ' ')}</div>}
      </div>
    )
  }

  return (
    <ChartErrorBoundary height={180}>
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: '10px 8px 4px',
      }}>
        <div style={{
          fontSize: 10, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 4, paddingLeft: 8,
        }}>
          Rep Quality
        </div>
        <div style={{ height: 145 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="rep"
                tick={{ fill: '#666', fontSize: 9 }}
                axisLine={{ stroke: '#2e2e2e' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#555', fontSize: 9 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar
                dataKey="score"
                radius={[4, 4, 0, 0]}
                isAnimationActive={animated}
                animationDuration={600}
              >
                {data.map((entry, idx) => (
                  <Cell key={idx} fill={getBarColor(entry.score)} />
                ))}
              </Bar>
              <Line
                type="monotone"
                dataKey="avg"
                stroke="#f0f0f0"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={animated}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartErrorBoundary>
  )
}
