import { useRef, useState, useEffect } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import useVoiceCoach from '../hooks/useVoiceCoach'

const PIE_COLORS = ['#00FFFF', '#8B5CF6', '#1D9E75', '#FFAA00', '#FF3333', '#888888']

const MUSIC_URLS = {
  high:   'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP',
  medium: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
  low:    'https://open.spotify.com/playlist/37i9dQZF1DX3rxVfibe1L0',
}

function FormScoreMeter({ score, grade }) {
  const R = 80, C = 2 * Math.PI * R
  const filled = (score / 100) * C
  const gc = grade === 'A' ? '#00FF88' : grade === 'B' ? '#FFAA00' : '#FF3333'
  return (
    <div style={{ textAlign: 'center', padding: '30px 0' }}>
      <svg width="200" height="200" viewBox="0 0 200 200">
        <defs>
          <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00FFFF" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={R} fill="none" stroke="#1e1e1e" strokeWidth="10" />
        <circle cx="100" cy="100" r={R} fill="none" stroke="url(#scoreGrad)"
          strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${filled} ${C - filled}`}
          strokeDashoffset={C / 4}
          style={{ transition: 'stroke-dasharray 1s ease' }}
        />
      </svg>
      <div style={{ marginTop: -120, fontSize: 36, fontWeight: 800, color: '#f0f0f0' }}>{score}%</div>
      <div style={{ fontSize: 10, color: '#888', letterSpacing: 2, marginTop: 4 }}>ACCURACY</div>
      <div style={{ marginTop: 60, fontSize: 10, color: '#888', letterSpacing: 2 }}>TECHNICAL GRADE</div>
      <div style={{
        display: 'inline-block', marginTop: 8, fontSize: 14, fontWeight: 700,
        color: gc, border: `1px solid ${gc}`, borderRadius: 20, padding: '4px 18px',
      }}>
        {grade}
      </div>
    </div>
  )
}

function AlarmPanel({ alarms }) {
  if (!alarms || alarms.length === 0) return null
  return (
    <div style={{
      background: '#1a0505', border: '1px solid #FF333366',
      borderRadius: 10, padding: 16, marginBottom: 16,
    }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#FF3333', letterSpacing: 1, marginBottom: 12 }}>
        ⚠ FORM ALERTS DETECTED
      </div>
      {alarms.map((alarm, i) => (
        <div key={i} style={{ marginBottom: 12, paddingBottom: 12, borderBottom: i < alarms.length - 1 ? '1px solid #2e2e2e' : 'none' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#FF8888', marginBottom: 6 }}>
            {alarm.message}
          </div>
          <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>Corrective measures:</div>
          {(alarm.correctives || []).map((c, j) => (
            <div key={j} style={{ fontSize: 12, color: '#FFAA88', paddingLeft: 12, marginBottom: 2 }}>
              → {c}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function SuggestionsPanel({ suggestions }) {
  if (!suggestions) return null
  const { hydration, intensity, music_msg, continue_msg, music_level } = suggestions
  const items = [
    { icon: '💧', label: 'Hydration', msg: hydration,     color: '#378ADD' },
    { icon: '⚡', label: 'Intensity', msg: intensity,     color: '#FFAA00' },
    { icon: '🎵', label: 'Music',     msg: music_msg,     color: '#8B5CF6', link: MUSIC_URLS[music_level] },
    { icon: '✓',  label: 'Continue',  msg: continue_msg,  color: '#1D9E75' },
  ]
  return (
    <div style={{
      background: '#0d1a0d', border: '1px solid #1D9E7566',
      borderRadius: 10, padding: 16,
    }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#1D9E75', letterSpacing: 1, marginBottom: 12 }}>
        SMART SUGGESTIONS
      </div>
      {items.map(s => (
        <div key={s.label} style={{ display: 'flex', gap: 10, marginBottom: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 16 }}>{s.icon}</span>
          <div style={{ fontSize: 12, color: '#ccc' }}>
            <span style={{ color: s.color, fontWeight: 600 }}>{s.label}: </span>
            {s.msg}
            {s.link && (
              <a href={s.link} target="_blank" rel="noopener noreferrer"
                style={{ color: '#8B5CF6', marginLeft: 6, textDecoration: 'underline', fontSize: 11 }}>
                Open playlist ↗
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

const BASE_URL = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
  ? import.meta.env.VITE_API_URL
  : 'http://127.0.0.1:8000'

export default function NexusResults({ data, videoFile }) {
  const videoRef = useRef(null)
  const lastSpokenRef = useRef(-1)
  const [reportCopied, setReportCopied] = useState(false)
  const { speak, isMuted, mute, unmute } = useVoiceCoach()

  const {
    summary, per_rep, feedback_distribution, rom_data,
    primary_joint, exercise, alarm_events, voice_alarms, suggestions,
  } = data

  const pieData = Object.entries(feedback_distribution || {}).map(([name, value]) => ({ name, value }))
  const cs = { background: '#111', border: '1px solid #1e1e1e', borderRadius: '10px', padding: '14px' }

  // Build video src — prefer backend-served URL. Avoid BASE_URL so it routes through Vite proxy
  const videoSrc = data.video_url
    ? data.video_url
    : (videoFile ? URL.createObjectURL(videoFile) : '')

  const generateReport = () => {
    const lines = [
      `NEXUS AI — WORKOUT REPORT`,
      `Exercise: ${exercise}  |  Date: ${new Date().toLocaleString()}`,
      ``,
      `PERFORMANCE`,
      `  Form Score:  ${summary.form_score_pct}%  (Grade ${summary.grade})`,
      `  Total Reps:  ${summary.total_reps}`,
      `  Duration:    ${summary.duration_s}s`,
      `  Intensity:   ${summary.intensity_rpm} RPM`,
      ``,
      `REP-BY-REP`,
      ...(per_rep || []).map(r => `  Rep ${r.rep}: ${r.accuracy}% — ${r.status}`),
      ``,
      `ALERTS`,
      ...(alarm_events || []).map(a => `  ⚠ ${a.message}`),
      ``,
      `SUGGESTIONS`,
      `  Hydration: ${suggestions?.hydration}`,
      `  Intensity: ${suggestions?.intensity}`,
      `  Music:     ${suggestions?.music_msg}`,
    ].join('\n')
    navigator.clipboard.writeText(lines)
    setReportCopied(true)
    setTimeout(() => setReportCopied(false), 2500)
  }

  return (
    <div style={{
      maxWidth: 1200, margin: '0 auto', padding: '24px 16px',
      fontFamily: 'Inter, sans-serif', color: '#f0f0f0',
    }}>
      {/* Header with copy report */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <span style={{
          background: 'linear-gradient(135deg, #00FFFF22, #8B5CF622)',
          border: '1px solid #00FFFF44', borderRadius: 20,
          padding: '6px 20px', fontSize: 12, fontWeight: 600,
          color: '#00FFFF', letterSpacing: 2,
        }}>
          NEXUS AI — {(exercise || 'EXERCISE').toUpperCase()} ANALYSIS
        </span>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => window.print()}
            style={{
              background: '#1D9E75', border: '1px solid #2e2e2e', borderRadius: 8,
              color: '#fff', padding: '8px 16px', fontSize: 12, fontWeight: 600,
              cursor: 'pointer', transition: 'all 0.2s',
            }}
          >
            📄 Download Report
          </button>
          <button
            onClick={generateReport}
            style={{
              background: reportCopied ? '#1D9E75' : '#1e1e1e',
              border: '1px solid #2e2e2e', borderRadius: 8,
              color: reportCopied ? '#fff' : '#ccc',
              padding: '8px 16px', fontSize: 12, fontWeight: 600,
              cursor: 'pointer', transition: 'all 0.2s',
            }}
          >
            {reportCopied ? '✓ Copied!' : '📋 Copy Text'}
          </button>
        </div>
      </div>

      {/* Alarm panel — full width at top */}
      {alarm_events && alarm_events.length > 0 && (
        <AlarmPanel alarms={alarm_events} />
      )}

      {/* Two-column */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Score meter */}
          <div style={cs}>
            <FormScoreMeter score={summary.form_score_pct} grade={summary.grade} />
          </div>

          {/* Metric cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              ['TIME',  `${summary.duration_s}s`,       '⏱'],
              ['VOL',   `${summary.total_reps} REPS`,   '📊'],
              ['RATE',  `${summary.intensity_rpm} RPM`, '⚡'],
              ['SCORE', `${summary.form_score_pct}%`,   '🎯'],
            ].map(([l, v, icon]) => (
              <div key={l} style={{ ...cs, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 10, color: '#888', letterSpacing: 1 }}>{icon} {l}</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#f0f0f0', marginTop: 2 }}>{v}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Video */}
          {(videoSrc) && (
            <div style={{ ...cs, padding: 0, overflow: 'hidden', position: 'relative' }}>
              <button
                onClick={isMuted ? unmute : mute}
                style={{
                  position: 'absolute', top: 12, right: 12, zIndex: 10,
                  background: 'rgba(0,0,0,0.6)', border: '1px solid #2e2e2e', borderRadius: 8,
                  color: isMuted ? '#888' : '#fff', padding: '6px 12px', fontSize: 13, cursor: 'pointer'
                }}
              >
                {isMuted ? '🔇 Voice Off' : '🔊 Voice On'}
              </button>
              <video
                ref={videoRef}
                src={videoSrc}
                controls
                onSeeked={() => { lastSpokenRef.current = -1 }}
                onTimeUpdate={(e) => {
                  if (isMuted) return
                  const t = e.target.currentTime
                  const alarms = voice_alarms || []
                  for (let a of alarms) {
                    if (t >= a.time && t <= a.time + 1.0 && lastSpokenRef.current !== a.time) {
                      speak(a.message)
                      lastSpokenRef.current = a.time
                      break
                    }
                  }
                }}
                style={{
                  width: '100%',
                  height: 'auto',
                  minHeight: 280,
                  objectFit: 'contain',
                  background: '#0a0a0a',
                  display: 'block',
                }}
              />
            </div>
          )}

          {/* Suggestions */}
          <SuggestionsPanel suggestions={suggestions} />

          {/* Rep table */}
          <div style={cs}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#888', letterSpacing: 1, marginBottom: 12 }}>
              REP-BY-REP BREAKDOWN
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {['REP #', 'ACCURACY', 'STATUS'].map(h => (
                    <th key={h} style={{
                      textAlign: 'left', padding: '8px 10px',
                      borderBottom: '1px solid #2e2e2e', color: '#888',
                      fontSize: 10, letterSpacing: 1,
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(per_rep || []).map(r => (
                  <tr key={r.rep} style={{ borderBottom: '1px solid #1e1e1e' }}>
                    <td style={{ padding: '10px', color: '#f0f0f0' }}>{r.rep}</td>
                    <td style={{ padding: '10px', color: '#f0f0f0' }}>{r.accuracy}%</td>
                    <td style={{ padding: '10px' }}>
                      <span style={{
                        color: r.status === 'GOOD' ? '#1D9E75' : '#FFAA00',
                        fontWeight: 600, fontSize: 12,
                      }}>
                        {r.status === 'GOOD' ? '✓ GOOD' : '⚠ NEEDS DEPTH'}
                      </span>
                    </td>
                  </tr>
                ))}
                {(!per_rep || per_rep.length === 0) && (
                  <tr>
                    <td colSpan={3} style={{ padding: '16px', color: '#555', textAlign: 'center' }}>
                      No reps detected
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div style={{ fontSize: 9, color: '#444', marginTop: 10, textAlign: 'center' }}>
              Nexus Biomechanical Vision Engine 1.0
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* ROM Chart */}
          <div style={cs}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#888', letterSpacing: 1, marginBottom: 12 }}>
              LIVE BIOMECHANICAL ROM —{' '}
              <span style={{ color: '#00FFFF' }}>
                {(primary_joint || 'knee_left').replace('_', ' ').toUpperCase()}
              </span>
            </div>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={rom_data || []}>
                  <defs>
                    <linearGradient id="romGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00FFFF" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#00FFFF" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e1e1e" />
                  <XAxis dataKey="time" tick={{ fill: '#555', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#555', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: '#111', border: '1px solid #2e2e2e', borderRadius: 8, fontSize: 12 }}
                    formatter={(v) => [`${v}°`, 'Angle']}
                    labelFormatter={t => `${t}s`}
                  />
                  <Area type="monotone" dataKey="angle" stroke="#00FFFF" fill="url(#romGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Feedback Pie */}
          <div style={cs}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#888', letterSpacing: 1, marginBottom: 12 }}>
              FEEDBACK DISTRIBUTION
            </div>
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                    outerRadius={90} innerRadius={50}
                    label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                    labelLine={false}>
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 11, color: '#888' }} />
                  <Tooltip contentStyle={{ background: '#111', border: '1px solid #2e2e2e', borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* AI Coach */}
          <div style={cs}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#888', letterSpacing: 1, marginBottom: 12 }}>
              AI COACH ANALYSIS
            </div>
            <div style={{
              background: '#0a0a0a', border: '1px solid #1e1e1e',
              borderRadius: 8, padding: 14, marginBottom: 12,
            }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f0f0f0' }}>
                <span style={{ borderLeft: '3px solid #8B5CF6', paddingLeft: 8 }}>
                  WORKOUT SUMMARY: {(exercise || '').toUpperCase()}
                </span>
              </div>
              <div style={{ fontSize: 10, color: '#555', marginTop: 6 }}>
                {new Date().toLocaleString()}
              </div>
            </div>
            <div style={{ fontSize: 12 }}>
              <div style={{ fontWeight: 600, color: '#888', marginBottom: 8, letterSpacing: 1 }}>
                PERFORMANCE METRICS
              </div>
              {[
                ['Total Reps',  summary.total_reps],
                ['Duration',    `${summary.duration_s}s`],
                ['Intensity',   `${summary.intensity_rpm} Reps/Min`],
                ['Form Score',  `${summary.form_score_pct}% Good Form`],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 4, marginBottom: 4, color: '#ccc' }}>
                  <span style={{ color: '#8B5CF6' }}>•</span>
                  <span style={{ fontWeight: 600, color: '#FFAA00' }}>{k}</span>
                  <span style={{ color: '#888' }}> : </span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
