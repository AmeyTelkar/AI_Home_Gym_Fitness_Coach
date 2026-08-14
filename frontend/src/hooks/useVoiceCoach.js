import { useRef, useState, useCallback } from 'react'

export default function useVoiceCoach() {
  const [isMuted, setIsMuted] = useState(false)
  const lastCue = useRef('')
  const lastSpoken = useRef(0)
  const COOLDOWN = 4000

  const speak = useCallback(
    (text) => {
      if (isMuted) return
      if (!text) return
      // If same text, only block if within cooldown
      if (text === lastCue.current && Date.now() - lastSpoken.current < COOLDOWN) return
      // If different text, only block if within a shorter overall cooldown (e.g. 1.5s) to avoid spam
      if (text !== lastCue.current && Date.now() - lastSpoken.current < 1500) return

      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.rate = 0.9
      u.pitch = 1.0

      const voices = window.speechSynthesis.getVoices()
      const eng = voices.find((v) => v.lang.startsWith('en'))
      if (eng) u.voice = eng

      window.speechSynthesis.speak(u)
      lastCue.current = text
      lastSpoken.current = Date.now()
    },
    [isMuted]
  )

  const mute = useCallback(() => {
    setIsMuted(true)
    window.speechSynthesis.cancel()
  }, [])

  const unmute = useCallback(() => {
    setIsMuted(false)
  }, [])

  return { speak, mute, unmute, isMuted }
}
