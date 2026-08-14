import React, { useState, useEffect } from 'react'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Legend, Tooltip,
} from 'recharts'
import ChartErrorBoundary from '../ChartErrorBoundary'

export default function ExerciseRadar({ exerciseBreakdown = {} }) {
  const [animated, setAnimated] = useState(false)
  useEffect(() => { setAnimated(true) }, [])

  const exercises = Object.keys(exerciseBreakdown)
  if (exercises.length === 0) {
    return (
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: 20, textAlign: 'center',
      }}>
        <h4 style={{
          fontSize: 11, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 14,
        }}>
          Exercise Breakdown
        </h4>
        <div style={{
          height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#555', fontSize: 13,
        }}>
          No data yet — complete a session to see this chart
        </div>
      </div>
    )
  }

  const data = exercises.map((ex) => ({
    exercise: ex.replace(/([A-Z])/g, ' $1').trim(),
    score: Math.round(exerciseBreakdown[ex].avg_score || 0),
    global: 72, // Hardcoded global average
    fullMark: 100,
  }))

  return (
    <ChartErrorBoundary height={280}>
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: '16px 12px 8px',
      }}>
        <h4 style={{
          fontSize: 11, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 8, paddingLeft: 4,
        }}>
          Exercise Breakdown
        </h4>
        <div style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} cx="50%" cy="50%" outerRadius="68%">
              <PolarGrid stroke="#2e2e2e" />
              <PolarAngleAxis
                dataKey="exercise"
                tick={{ fill: '#aaa', fontSize: 10 }}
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
              />
              <Radar
                name="Your Score"
                dataKey="score"
                stroke="#1D9E75"
                fill="#1D9E75"
                fillOpacity={0.3}
                strokeWidth={2}
                isAnimationActive={animated}
                animationDuration={800}
              />
              <Radar
                name="Global Avg"
                dataKey="global"
                stroke="#888"
                fill="transparent"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                isAnimationActive={animated}
              />
              <Legend
                wrapperStyle={{ fontSize: 10, color: '#888' }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartErrorBoundary>
  )
}
