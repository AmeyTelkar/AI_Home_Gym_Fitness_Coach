import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getHealth } from '../api/client'

const DEMO_EXERCISES = [
  {
    name: 'BodyWeightSquats',
    emoji: '🏋️',
    joints: ['knees', 'hips', 'spine'],
    subtitle: 'Perfect for leg strength and glutes at home',
  },
  {
    name: 'Lunges',
    emoji: '🦵',
    joints: ['knees', 'hips', 'balance'],
    subtitle: 'Build quad strength and improve balance',
  },
  {
    name: 'PushUps',
    emoji: '💪',
    joints: ['chest', 'elbows', 'shoulders'],
    subtitle: 'Upper body strength — no equipment needed',
  },
  {
    name: 'PullUps',
    emoji: '🧗',
    joints: ['back', 'shoulders', 'elbows'],
    subtitle: 'Back and bicep strength — bar required',
  },
]

export default function ExerciseSelect({ onMusicUpload }) {
  const [allClasses, setAllClasses] = useState([])
  const [loading, setLoading] = useState(true)

  const handleMusicChange = (e) => {
    const file = e.target.files[0]
    if (file && onMusicUpload) {
      const url = URL.createObjectURL(file)
      onMusicUpload(url, file.name)
    }
  }

  useEffect(() => {
    getHealth()
      .then((data) => {
        setAllClasses(data.classes || [])
      })
      .catch(() => {
        setAllClasses([])
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      {/* Hero */}
      <div className="text-center mb-12 animate-fade-in">
        <h1 className="text-4xl md:text-5xl font-bold mb-4">
          <span className="text-primary">AI</span> Home & Gym Fitness Coach
        </h1>
        <p className="text-text2 text-lg max-w-2xl mx-auto mb-8">
          AI-powered home and gym workout coach. Real-time form analysis, rep counting,
          and corrective feedback — no gym trainer needed.
        </p>
        
        {/* Workout Booster Music Upload */}
        <div className="max-w-md mx-auto glass-card p-4 rounded-2xl border border-primary/20 flex flex-col items-center justify-center gap-3 animate-slide-up" style={{ position: 'relative', zIndex: 10 }}>
          <div className="w-10 h-10 rounded-full bg-surface2 flex items-center justify-center text-xl text-primary">
            🎧
          </div>
          <div className="text-center">
            <h3 className="text-sm font-bold text-text1">Workout Booster Audio</h3>
            <p className="text-xs text-text2">Upload MP3/MP4 music to play during exercise</p>
          </div>
          {/* Use a native label wrapping the input — this is the ONLY bulletproof way */}
          <label 
            htmlFor="music-file-picker"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '8px 24px',
              fontSize: '12px',
              borderRadius: '9999px',
              border: '1px solid rgba(0,255,136,0.3)',
              color: '#ccc',
              cursor: 'pointer',
              transition: 'all 0.2s',
              background: 'transparent',
              position: 'relative',
              zIndex: 20,
            }}
            onMouseEnter={(e) => { e.target.style.background = 'rgba(0,255,136,0.1)'; e.target.style.color = '#00FF88'; }}
            onMouseLeave={(e) => { e.target.style.background = 'transparent'; e.target.style.color = '#ccc'; }}
          >
            🎵 Select MP3/MP4 File
          </label>
          <input 
            id="music-file-picker"
            type="file" 
            style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0, overflow: 'hidden', zIndex: -1 }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && onMusicUpload) {
                console.log("[KinetiX] Music file selected:", file.name, file.type, file.size);
                const url = URL.createObjectURL(file);
                onMusicUpload(url, file.name);
              }
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Exercise Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
        {DEMO_EXERCISES.map((ex, idx) => (
          <div
            key={ex.name}
            className="glass-card p-6 flex flex-col animate-slide-up"
            style={{ animationDelay: `${idx * 80}ms` }}
          >
            {/* Emoji + Name */}
            <div className="flex items-center gap-3 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-3xl">
                {ex.emoji}
              </div>
              <div>
                <h3 className="text-lg font-bold text-text1">
                  {ex.name.replace(/([A-Z])/g, ' $1').trim()}
                </h3>
                <p className="text-xs text-text2">{ex.subtitle}</p>
              </div>
            </div>

            {/* Joints monitored */}
            <div className="flex flex-wrap gap-2 mb-6">
              {ex.joints.map((j) => (
                <span key={j} className="pill-primary text-[11px]">
                  {j}
                </span>
              ))}
            </div>

            {/* Action buttons */}
            <div className="mt-auto flex gap-3">
              <Link
                to={`/live/${ex.name}`}
                className="btn-primary flex-1 text-center text-sm py-2.5"
              >
                Start Live ↗
              </Link>
              <Link
                to={`/upload?ex=${ex.name}`}
                className="btn-outline flex-1 text-center text-sm py-2.5"
              >
                Upload Video
              </Link>
            </div>
          </div>
        ))}
      </div>

      {/* Home & Gym tagline */}
      <div className="glass-card p-6 animate-fade-in">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-surface2 flex items-center justify-center">
            <span className="text-text2 text-sm">🎯</span>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text1">
              Trained on home & gym exercises · Real-time form feedback · Works with webcam or mobile
            </h3>
            <p className="text-xs text-text2">
              Select an exercise above to start your session — no gym trainer needed
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pr-2">
          {DEMO_EXERCISES.map((ex) => (
            <span
              key={ex.name}
              className="pill text-[11px] hover:border-primary/50 hover:text-text1 transition-colors cursor-default"
            >
              {ex.name.replace(/([A-Z])/g, ' $1').trim()}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
