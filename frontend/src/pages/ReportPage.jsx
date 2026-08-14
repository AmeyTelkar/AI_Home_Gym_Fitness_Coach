import React, { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getSessionDetail, downloadSessionReport } from '../api/client'

function getScoreColor(score) {
  if (score > 80) return '#1D9E75'
  if (score > 60) return '#BA7517'
  return '#E24B4A'
}

function riskBarColor(risk) {
  if (risk <= 0.3) return '#1D9E75'
  if (risk <= 0.6) return '#BA7517'
  return '#E24B4A'
}

export default function ReportPage() {
  const { sessionId } = useParams()
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!sessionId) return
    setLoading(true)
    getSessionDetail(sessionId)
      .then((data) => {
        if (data.error) {
          setError(data.error)
        } else {
          setSession(data)
        }
      })
      .catch((err) => setError(err.message || 'Failed to load session'))
      .finally(() => setLoading(false))
  }, [sessionId])

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await downloadSessionReport(sessionId)
    } catch (err) {
      alert('Failed to download report: ' + err.message)
    } finally {
      setDownloading(false)
    }
  }

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', background: '#0f0f0f', display: 'flex',
        alignItems: 'center', justifyContent: 'center', color: '#888',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
          <div style={{ fontSize: 14 }}>Loading report...</div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div style={{
        minHeight: '100vh', background: '#0f0f0f', display: 'flex',
        alignItems: 'center', justifyContent: 'center', color: '#E24B4A',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>❌</div>
          <div style={{ fontSize: 14 }}>{error}</div>
        </div>
      </div>
    )
  }

  if (!session) return null

  const exercise = session.exercise_class || 'Unknown'
  const exerciseDisplay = exercise.replace(/([A-Z])/g, ' $1').trim()
  const avgScore = session.avg_form_score || 0
  const repCount = session.rep_count || 0
  const duration = session.duration_seconds || 0
  const worstJoints = session.worst_joints || []
  const commonErrors = session.common_errors || []
  const coaching = session.coaching_summary || ''
  const reps = session.reps || []

  const dateStr = session.timestamp
    ? new Date(session.timestamp).toLocaleDateString('en-US', {
        month: 'long', day: 'numeric', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—'

  let primaryError = 'None'
  if (commonErrors.length > 0) {
    const first = commonErrors[0]
    primaryError = Array.isArray(first)
      ? first[0]?.replace(/_/g, ' ')
      : String(first).replace(/_/g, ' ')
  }

  return (
    <div style={{
      minHeight: '100vh', background: '#0f0f0f', color: '#f0f0f0',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '40px 20px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div>
            <span style={{ fontSize: 28, fontWeight: 800, color: '#1D9E75' }}>KinetiX</span>
            <span style={{ fontSize: 12, color: '#888', marginLeft: 12 }}>Biomechanical Analysis Report</span>
          </div>
          <button
            onClick={handleDownload}
            disabled={downloading}
            style={{
              background: '#1D9E75', border: 'none', borderRadius: 8,
              color: '#fff', fontSize: 12, padding: '8px 16px', cursor: 'pointer',
              opacity: downloading ? 0.6 : 1,
            }}
          >
            {downloading ? '⏳ Generating...' : '📄 Download PDF'}
          </button>
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{exerciseDisplay}</h1>
        <p style={{ fontSize: 12, color: '#888', marginBottom: 24 }}>{dateStr}</p>

        <div style={{ height: 1, background: '#2e2e2e', marginBottom: 24 }} />

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 32 }}>
          {[
            { label: 'Form Score', value: Math.round(avgScore), color: getScoreColor(avgScore) },
            { label: 'Rep Count', value: repCount, color: '#f0f0f0' },
            { label: 'Duration', value: `${duration}s`, color: '#f0f0f0' },
            { label: 'Primary Error', value: primaryError, color: primaryError !== 'None' ? '#E24B4A' : '#888' },
          ].map((s) => (
            <div key={s.label} style={{
              background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
              padding: '16px 8px', textAlign: 'center',
            }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 9, color: '#888', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* Joint Risk */}
        {worstJoints.length > 0 && (
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            padding: 20, marginBottom: 24,
          }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Joint Risk Assessment</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {worstJoints.map(([joint, risk]) => (
                <div key={joint} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, color: '#888', width: 120, flexShrink: 0 }}>
                    {joint.replace(/_/g, ' ')}
                  </span>
                  <div style={{ flex: 1, height: 8, background: '#242424', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{
                      width: `${Math.min(risk * 100, 100)}%`, height: '100%', borderRadius: 4,
                      background: riskBarColor(risk),
                    }} />
                  </div>
                  <span style={{ fontSize: 11, color: '#888', fontFamily: 'monospace', width: 36, textAlign: 'right' }}>
                    {Math.round(risk * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Coaching Cues */}
        {(commonErrors.length > 0 || coaching) && (
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            padding: 20, marginBottom: 24,
          }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Coaching Cues</h3>
            {commonErrors.slice(0, 3).map((err, i) => {
              const name = Array.isArray(err) ? err[0] : err
              const count = Array.isArray(err) ? err[1] : 1
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#E24B4A', flexShrink: 0 }} />
                  <span style={{ fontSize: 13 }}>
                    {String(name).replace(/_/g, ' ')} ({count}x)
                  </span>
                </div>
              )
            })}
            {coaching && (
              <div style={{
                background: '#242424', borderRadius: 8, padding: '10px 14px', marginTop: 12,
              }}>
                <span style={{ fontSize: 13, color: '#1D9E75' }}>💡 {coaching}</span>
              </div>
            )}
          </div>
        )}

        {/* Rep scores */}
        {reps.length > 0 && (
          <div style={{
            background: '#1a1a1a', border: '1px solid #2e2e2e', borderRadius: 12,
            padding: 20, marginBottom: 24,
          }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Form Score per Rep</h3>
            <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 100 }}>
              {reps.map((rep, i) => {
                const score = rep.form_score || 0
                return (
                  <div key={i} style={{
                    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
                  }}>
                    <span style={{ fontSize: 9, color: '#888', marginBottom: 2 }}>{Math.round(score)}</span>
                    <div style={{
                      width: '100%', maxWidth: 24,
                      height: `${Math.max(score, 5)}%`,
                      background: getScoreColor(score),
                      borderRadius: '3px 3px 0 0',
                    }} />
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ textAlign: 'center', color: '#555', fontSize: 11, marginTop: 32 }}>
          Generated by KinetiX · Nexus AESCode Hackathon 2026
        </div>
      </div>
    </div>
  )
}
