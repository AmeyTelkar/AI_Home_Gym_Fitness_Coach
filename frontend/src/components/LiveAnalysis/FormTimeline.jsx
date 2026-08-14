import React, { useState, useEffect } from 'react'
import {
  LineChart, Line, XAxis, YAxis, ReferenceLine, ReferenceArea,
  ResponsiveContainer, Tooltip,
} from 'recharts'
import ChartErrorBoundary from '../ChartErrorBoundary'

export default function FormTimeline({ formScores = [] }) {
  const [animated, setAnimated] = useState(false)
  useEffect(() => { setAnimated(true) }, [])

  if (!formScores || formScores.length === 0) {
    return (
      <div style={{
        height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#666', fontSize: 12, background: '#1a1a1a', borderRadius: 12,
        border: '1px solid #2e2e2e',
      }}>
        No data yet — start a session to see your form timeline
      </div>
    )
  }

  // Sliding window: last 120 data points
  const recent = formScores.slice(-120)
  const data = recent.map((score, i) => ({
    time: i,
    score: Math.round(score),
  }))

  // Custom dot color based on score
  const renderDot = (props) => {
    const { cx, cy, payload } = props
    if (!cx || !cy) return null
    const s = payload.score
    const fill = s > 75 ? '#1D9E75' : s > 50 ? '#BA7517' : '#E24B4A'
    return <circle cx={cx} cy={cy} r={2} fill={fill} stroke="none" />
  }

  return (
    <ChartErrorBoundary height={140}>
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: '10px 8px 4px',
      }}>
        <div style={{
          fontSize: 10, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 4, paddingLeft: 8,
        }}>
          Form Score Timeline
        </div>
        <div style={{ height: 110 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <ReferenceArea y1={75} y2={100} fill="#1D9E75" fillOpacity={0.05} />
              <ReferenceArea y1={0} y2={50} fill="#E24B4A" fillOpacity={0.03} />
              <ReferenceLine
                y={75}
                stroke="#1D9E75"
                strokeDasharray="4 4"
                strokeOpacity={0.5}
                label={{ value: 'Good', fill: '#1D9E75', fontSize: 9, position: 'right' }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 50, 100]}
                tick={{ fill: '#555', fontSize: 9 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <XAxis dataKey="time" hide />
              <Tooltip
                contentStyle={{
                  background: '#1a1a1a', border: '1px solid #2e2e2e',
                  borderRadius: 8, color: '#f0f0f0', fontSize: 11,
                }}
                labelFormatter={() => ''}
                formatter={(v) => [`${v}`, 'Score']}
              />
              <Line
                type="monotone"
                dataKey="score"
                stroke="#1D9E75"
                strokeWidth={1.5}
                dot={renderDot}
                isAnimationActive={animated}
                animationDuration={500}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartErrorBoundary>
  )
}
