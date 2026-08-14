import React from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

export default function ProgressChart({ formTrend }) {
  if (!formTrend || formTrend.length === 0) {
    return (
      <div className="glass-card p-6">
        <h3 className="text-sm font-semibold text-text2 uppercase tracking-wider mb-4">
          Progress
        </h3>
        <div className="flex items-center justify-center h-48 text-text2 text-sm">
          No session data yet — start a workout to see your progress
        </div>
      </div>
    )
  }

  const data = formTrend.map((score, idx) => ({
    session: idx + 1,
    score: Math.round(score),
  }))

  return (
    <div className="glass-card p-6">
      <h3 className="text-sm font-semibold text-text2 uppercase tracking-wider mb-4">
        Form Progress — Last {data.length} Sessions
      </h3>
      <div style={{ height: 220 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="gradPrimary" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1D9E75" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#1D9E75" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#2e2e2e" />
            <XAxis
              dataKey="session"
              tick={{ fill: '#888888', fontSize: 11 }}
              axisLine={{ stroke: '#2e2e2e' }}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fill: '#888888', fontSize: 11 }}
              axisLine={{ stroke: '#2e2e2e' }}
            />
            <Tooltip
              contentStyle={{
                background: '#1a1a1a',
                border: '1px solid #2e2e2e',
                borderRadius: 8,
                color: '#f0f0f0',
                fontSize: 12,
              }}
              labelFormatter={(v) => `Session ${v}`}
            />
            <Area
              type="monotone"
              dataKey="score"
              stroke="#1D9E75"
              strokeWidth={2}
              fill="url(#gradPrimary)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
