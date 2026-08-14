import React from 'react'

export default function FeedbackPanel({
  wsResult,
  isRecording,
  onStart,
  onStop,
}) {
  const renderContent = () => {
    // State 1: No result yet
    if (!wsResult) {
      return (
        <div className="text-center py-6">
          <div className="text-3xl mb-3">🎯</div>
          <p className="text-text2 text-sm">
            Position yourself in frame and press <b className="text-text1">Start</b>
          </p>
        </div>
      )
    }

    const { status } = wsResult

    // State 2: Buffering
    if (status === 'buffering') {
      const frames = wsResult.frames || 0
      const pct = Math.round((frames / 30) * 100)
      return (
        <div className="py-4">
          <p className="text-text2 text-sm mb-3 text-center">
            Buffering... <span className="text-text1 font-mono">{frames}/30</span>
          </p>
          <div className="w-full h-2 bg-surface2 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )
    }

    // State 3: No pose detected
    if (status === 'no_pose') {
      return (
        <div className="text-center py-6">
          <div className="text-3xl mb-3">👤</div>
          <p className="text-text2 text-sm">
            No pose detected — step back from camera
          </p>
        </div>
      )
    }

    // State 4 & 5: OK status
    if (status === 'ok') {
      const {
        exercise_class,
        is_fitness_exercise,
        form_score,
        coaching_cue,
        error_categories,
        confidence,
        training_mode,
        available_classes,
      } = wsResult

      // Non-fitness exercise
      if (!is_fitness_exercise) {
        return (
          <div className="py-4 text-center">
            <div className="pill-primary text-sm mb-3 inline-flex">{exercise_class}</div>
            <p className="text-text2 text-sm">
              Form analysis not available for this activity
            </p>
          </div>
        )
      }

      // Fitness exercise — full feedback
      return (
        <div className="py-2 space-y-4">
          {/* Exercise badge */}
          <div className="flex items-center justify-between">
            <span className="pill-primary text-xs">{exercise_class}</span>
            <span className="text-[10px] text-text2 font-mono">
              conf: {Math.round((confidence || 0) * 100)}%
            </span>
          </div>

          {/* Form score */}
          <div className="text-center">
            <div
              className="score-number text-5xl font-black animate-score-pop"
              style={{
                color:
                  form_score > 80
                    ? '#1D9E75'
                    : form_score > 60
                    ? '#BA7517'
                    : '#E24B4A',
              }}
            >
              {Math.round(form_score || 0)}
            </div>
            <p className="text-xs text-text2 mt-1">Form Score</p>
          </div>

          {/* Error badges */}
          {error_categories && error_categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5 justify-center">
              {error_categories.map((err, i) => (
                <span key={i} className="pill-danger text-[10px]">
                  {err.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          )}

          {/* Coaching cue */}
          {coaching_cue && (
            <div className="bg-surface2 rounded-xl px-4 py-3 animate-fade-in">
              <p className="text-sm text-text1 leading-relaxed">
                💡 {coaching_cue}
              </p>
            </div>
          )}

          {/* Demo mode indicator */}
          {training_mode === 'demo' && (
            <div className="text-xs text-text2 text-center border border-border-dark rounded-full px-3 py-1">
              Demo mode · {available_classes?.join(' · ')}
            </div>
          )}
        </div>
      )
    }

    // Error state
    return (
      <div className="text-center py-6">
        <p className="text-danger text-sm">{wsResult.message || 'Unknown error'}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {renderContent()}

      {/* Start / Stop button */}
      <button
        onClick={isRecording ? onStop : onStart}
        className={`w-full py-3 rounded-xl font-semibold text-white text-sm transition-all duration-200 active:scale-95 ${
          isRecording
            ? 'bg-red-600 hover:bg-red-700'
            : 'bg-primary hover:brightness-110'
        }`}
      >
        {isRecording ? '■ Stop Session' : '▶ Start Session'}
      </button>
    </div>
  )
}
