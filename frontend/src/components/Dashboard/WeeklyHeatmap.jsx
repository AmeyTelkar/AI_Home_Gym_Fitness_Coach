import React, { useState, useMemo } from 'react'

// Color scale: gray → amber → teal
function heatmapColor(score) {
  if (score == null) return '#2e2e2e'
  if (score < 30) return `rgba(226,75,74,${0.3 + score / 100})`
  if (score < 60) return `rgba(186,117,23,${0.4 + score / 200})`
  return `rgba(29,158,117,${0.3 + score / 150})`
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function WeeklyHeatmap({ sessions = [], onDateClick }) {
  const [hoveredCell, setHoveredCell] = useState(null)

  // Build 8-week grid from sessions
  const grid = useMemo(() => {
    const today = new Date()
    const rows = []

    for (let week = 7; week >= 0; week--) {
      const row = []
      for (let day = 0; day < 7; day++) {
        const d = new Date(today)
        // Go back (week * 7) days, then adjust to correct weekday
        const daysAgo = week * 7 + (6 - day) + (today.getDay() === 0 ? 6 : today.getDay() - 1) - day
        d.setDate(today.getDate() - (week * 7 + (6 - day)))
        // Simplify: just use sequential dates
        const cellDate = new Date(today)
        cellDate.setDate(today.getDate() - week * 7 - (6 - day))
        const dateKey = cellDate.toISOString().split('T')[0]

        // Find sessions for this date
        const daySessions = sessions.filter(s => {
          if (!s.timestamp) return false
          const ts = new Date(s.timestamp).toISOString().split('T')[0]
          return ts === dateKey
        })

        const avgScore = daySessions.length > 0
          ? daySessions.reduce((sum, s) => sum + (s.avg_form_score || 0), 0) / daySessions.length
          : null

        row.push({ dateKey, avgScore, count: daySessions.length, date: cellDate })
      }
      rows.push(row)
    }
    return rows
  }, [sessions])

  if (!sessions || sessions.length === 0) {
    return (
      <div style={{
        background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
        padding: 20, textAlign: 'center',
      }}>
        <h4 style={{
          fontSize: 11, color: '#888', textTransform: 'uppercase',
          letterSpacing: 1, marginBottom: 14,
        }}>
          Weekly Activity
        </h4>
        <div style={{
          height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#555', fontSize: 13,
        }}>
          No data yet — complete a session to see this chart
        </div>
      </div>
    )
  }

  return (
    <div style={{
      background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
      padding: '16px 16px 12px',
    }}>
      <h4 style={{
        fontSize: 11, color: '#888', textTransform: 'uppercase',
        letterSpacing: 1, marginBottom: 12,
      }}>
        Weekly Activity Heatmap
      </h4>

      {/* Day labels */}
      <div style={{ display: 'flex', gap: 3, marginBottom: 4, paddingLeft: 44 }}>
        {DAYS.map(d => (
          <div key={d} style={{
            flex: 1, textAlign: 'center', fontSize: 9, color: '#666',
          }}>
            {d}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {grid.map((row, weekIdx) => (
          <div key={weekIdx} style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
            {/* Week label */}
            <div style={{ width: 40, fontSize: 9, color: '#555', textAlign: 'right', paddingRight: 4 }}>
              {weekIdx === 0 ? '8w ago' : weekIdx === grid.length - 1 ? 'This wk' : ''}
            </div>
            {row.map((cell, dayIdx) => {
              const isHovered = hoveredCell === `${weekIdx}-${dayIdx}`
              return (
                <div
                  key={dayIdx}
                  title={cell.avgScore != null
                    ? `${cell.dateKey}: Score ${Math.round(cell.avgScore)} (${cell.count} session${cell.count > 1 ? 's' : ''})`
                    : `${cell.dateKey}: No sessions`
                  }
                  onClick={() => cell.count > 0 && onDateClick?.(cell.dateKey)}
                  onMouseEnter={() => setHoveredCell(`${weekIdx}-${dayIdx}`)}
                  onMouseLeave={() => setHoveredCell(null)}
                  style={{
                    flex: 1,
                    aspectRatio: '1/1',
                    maxHeight: 22,
                    borderRadius: 3,
                    background: heatmapColor(cell.avgScore),
                    cursor: cell.count > 0 ? 'pointer' : 'default',
                    border: isHovered ? '1px solid #f0f0f0' : '1px solid transparent',
                    transition: 'border-color 0.15s, transform 0.15s',
                    transform: isHovered ? 'scale(1.15)' : 'scale(1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 7, color: cell.avgScore != null ? '#fff' : 'transparent',
                    fontWeight: 600,
                  }}
                >
                  {cell.avgScore != null ? Math.round(cell.avgScore) : ''}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, marginTop: 10,
        justifyContent: 'center',
      }}>
        <span style={{ fontSize: 9, color: '#666' }}>Low</span>
        {[0, 25, 50, 75, 100].map(v => (
          <div key={v} style={{
            width: 12, height: 12, borderRadius: 2,
            background: heatmapColor(v),
          }} />
        ))}
        <span style={{ fontSize: 9, color: '#666' }}>High</span>
      </div>
    </div>
  )
}
