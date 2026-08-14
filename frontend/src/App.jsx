import React, { useState } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import ExerciseSelect from './components/ExerciseSelect'
import LiveAnalysis from './components/LiveAnalysis'
import VideoUpload from './components/VideoUpload'
import Dashboard from './components/Dashboard'
import MobileCamera from './components/MobileCamera'
import ReportPage from './pages/ReportPage'
import NexusLivePage from './pages/NexusLivePage'
import NexusMobileCam from './pages/NexusMobileCam'

export default function App() {
  const location = useLocation()
  const isMobileCam = location.pathname === '/camera' || location.pathname === '/nexus-mobile-cam'
  const isReport = location.pathname.startsWith('/report/')

  // Global persistent workout music
  const [musicUrl, setMusicUrl] = useState(null)
  const [musicName, setMusicName] = useState('')

  return (
    <div className="min-h-screen bg-[#0f0f0f] relative overflow-hidden">
      {!isMobileCam && !isReport && <Navbar />}
      
      <main className={isMobileCam || isReport ? '' : 'pt-16'}>
        <Routes>
          <Route path="/"                  element={<ExerciseSelect onMusicUpload={(url, name) => { setMusicUrl(url); setMusicName(name); }} />} />
          <Route path="/live/:exerciseType" element={<LiveAnalysis />} />
          <Route path="/upload"            element={<VideoUpload />} />
          <Route path="/dashboard"         element={<Dashboard />} />
          <Route path="/camera"            element={<MobileCamera />} />
          <Route path="/report/:sessionId" element={<ReportPage />} />
          <Route path="/nexus-live"        element={<NexusLivePage />} />
          <Route path="/nexus-mobile-cam"  element={<NexusMobileCam />} />
        </Routes>
      </main>

      {/* Persistent Global Floating Music Player */}
      {musicUrl && (
        <div className="fixed bottom-6 right-6 z-50 glass-card p-4 rounded-2xl flex flex-col gap-2 shadow-[0_0_30px_rgba(0,255,136,0.15)] animate-fade-in animate-slide-up border border-primary/20 bg-[#141414]/90 backdrop-blur-xl max-w-[280px]">
          <div className="flex items-center justify-between gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
              <span className="text-sm">🎵</span>
            </div>
            <div className="flex-1 truncate">
              <p className="text-[10px] text-primary uppercase font-bold tracking-wider">Workout Booster</p>
              <p className="text-xs text-text1 truncate font-medium">{musicName || 'Playing Music...'}</p>
            </div>
            <button 
              onClick={() => {
                if (musicUrl) URL.revokeObjectURL(musicUrl);
                setMusicUrl(null);
                setMusicName('');
              }}
              className="w-6 h-6 rounded-full bg-surface2 hover:bg-red-500/20 text-text2 hover:text-red-400 flex items-center justify-center transition-colors text-xs"
              title="Close Player"
            >
              ✕
            </button>
          </div>
          <audio 
            src={musicUrl} 
            controls 
            autoPlay 
            loop 
            className="w-full h-8 outline-none mt-1 opacity-80 hover:opacity-100 transition-opacity" 
            style={{ filter: 'invert(100%) hue-rotate(180deg) brightness(1.2)' }}
          />
        </div>
      )}
    </div>
  )
}
