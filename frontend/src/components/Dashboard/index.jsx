import React, { useEffect, useState } from 'react'
import { getUserStats, getUserSessions, deleteSession, downloadSessionReport, clearAllSessions } from '../../api/client'
import StatsCards from './StatsCards'
import ProgressChart from './ProgressChart'
import WeeklyHeatmap from './WeeklyHeatmap'
import ExerciseRadar from './ExerciseRadar'

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [dateFilter, setDateFilter] = useState(null)

  const loadData = () => {
    setLoading(true)
    Promise.all([getUserStats('demo_user'), getUserSessions('demo_user')])
      .then(([statsData, sessionsData]) => {
        setStats(statsData)
        setSessions(sessionsData.sessions || [])
      })
      .catch((err) => console.error('Dashboard load error:', err))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadData() }, [])

  const handleDelete = async (sessionId) => {
    if (!window.confirm('Delete this session?')) return
    try {
      await deleteSession(sessionId)
      setSessions((prev) => prev.filter((s) => s._id !== sessionId))
      const newStats = await getUserStats('demo_user')
      setStats(newStats)
    } catch (err) {
      console.error('Delete failed:', err)
    }
  }

  const handleClearAll = async () => {
    if (!window.confirm('Are you absolutely sure you want to delete ALL your session history? This cannot be undone.')) return
    try {
      await clearAllSessions('demo_user')
      setSessions([])
      const newStats = await getUserStats('demo_user')
      setStats(newStats)
    } catch (err) {
      console.error('Clear all failed:', err)
    }
  }

  const handleDateClick = (dateKey) => {
    setDateFilter(dateFilter === dateKey ? null : dateKey)
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-bold mb-8">Dashboard</h1>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-64 rounded-2xl mb-8" />
        <div className="skeleton h-48 rounded-2xl" />
      </div>
    )
  }

  const exerciseBreakdown = stats?.exercise_breakdown || {}

  // Filter sessions by date if dateFilter is set
  const filteredSessions = dateFilter
    ? sessions.filter(s => {
        if (!s.timestamp) return false
        return new Date(s.timestamp).toISOString().split('T')[0] === dateFilter
      })
    : sessions

  function getScoreColor(score) {
    if (score > 80) return '#1D9E75'
    if (score > 60) return '#BA7517'
    return '#E24B4A'
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 animate-fade-in">
      <h1 className="text-3xl font-bold mb-8">
        Performance <span className="text-primary">Dashboard</span>
      </h1>

      <div className="mb-8">
        <StatsCards stats={stats} />
      </div>

      {/* Row 1: Progress + Heatmap */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        <ProgressChart formTrend={stats?.form_trend || []} />
        <WeeklyHeatmap sessions={sessions} onDateClick={handleDateClick} />
      </div>

      {/* Row 2: Exercise Radar */}
      {Object.keys(exerciseBreakdown).length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <ExerciseRadar exerciseBreakdown={exerciseBreakdown} />
        </div>
      )}

      {/* Recent sessions with delete button */}
      <div className="glass-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border-dark" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 className="text-sm font-semibold text-text2 uppercase tracking-wider">
            Recent Sessions
            {dateFilter && (
              <span style={{ marginLeft: 8, color: '#1D9E75', fontSize: 11, fontWeight: 400 }}>
                — {dateFilter}
                <button
                  onClick={() => setDateFilter(null)}
                  style={{ marginLeft: 6, color: '#888', cursor: 'pointer', background: 'none', border: 'none', fontSize: 11 }}
                >
                  ✕ clear
                </button>
              </span>
            )}
          </h3>
          {sessions.length > 0 && (
            <button
              onClick={handleClearAll}
              style={{
                background: 'rgba(226, 75, 74, 0.1)', color: '#E24B4A', border: '1px solid rgba(226, 75, 74, 0.3)',
                borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(226, 75, 74, 0.2)'; e.currentTarget.style.borderColor = '#E24B4A' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(226, 75, 74, 0.1)'; e.currentTarget.style.borderColor = 'rgba(226, 75, 74, 0.3)' }}
            >
              Clear All Data
            </button>
          )}
        </div>
        {filteredSessions.length === 0 ? (
          <div className="px-6 py-12 text-center text-text2 text-sm">
            {dateFilter
              ? `No sessions on ${dateFilter}`
              : 'No sessions yet — complete a workout to see results here'
            }
          </div>
        ) : (
          <div className="divide-y divide-border-dark">
            {filteredSessions.map((session) => (
              <div
                key={session._id}
                className="px-6 py-4 flex items-center justify-between hover:bg-surface2/50 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-text1">
                    {session.exercise_class?.replace(/([A-Z])/g, ' $1').trim()}
                  </p>
                  <p className="text-xs text-text2">
                    {session.timestamp
                      ? new Date(session.timestamp).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-xs text-text2">
                    {session.rep_count || 0} reps
                  </span>
                  <span
                    className="text-lg font-bold score-number"
                    style={{ color: getScoreColor(session.avg_form_score || 0) }}
                  >
                    {Math.round(session.avg_form_score || 0)}
                  </span>
                  <button
                    onClick={() => downloadSessionReport(session._id).catch(e => alert('PDF failed: ' + e.message))}
                    title="Download PDF report"
                    style={{
                      background: 'none', border: '1px solid #1a3a2a',
                      borderRadius: 6, color: '#1D9E75', fontSize: 11,
                      padding: '4px 8px', cursor: 'pointer',
                      opacity: 0.7, transition: 'opacity 0.2s',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.opacity = 1}
                    onMouseLeave={(e) => e.currentTarget.style.opacity = 0.7}
                  >
                    PDF
                  </button>
                  <button
                    onClick={() => handleDelete(session._id)}
                    title="Delete session"
                    style={{
                      background: 'none', border: '1px solid #3a2020',
                      borderRadius: 6, color: '#E24B4A', fontSize: 13,
                      padding: '4px 8px', cursor: 'pointer',
                      opacity: 0.7, transition: 'opacity 0.2s',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.opacity = 1}
                    onMouseLeave={(e) => e.currentTarget.style.opacity = 0.7}
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
