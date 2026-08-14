import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor — log in dev
api.interceptors.request.use((config) => {
  if (import.meta.env.DEV) {
    console.debug(`API ${config.method?.toUpperCase()} ${config.url}`)
  }
  return config
})

// Response interceptor — normalize errors
api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const message = err.response?.data?.detail || err.message || 'Unknown error'
    console.error('API Error:', message)
    return Promise.reject(new Error(message))
  }
)

// ── Sessions ──────────────────────────────

export const saveSession = (sessionData) =>
  api.post('/api/sessions', sessionData)

export const getUserSessions = (userId) =>
  api.get(`/api/sessions/${userId}`)

export const getUserStats = (userId) =>
  api.get(`/api/sessions/${userId}/stats`)

export const deleteSession = (sessionId) =>
  api.delete(`/api/sessions/${sessionId}`)

export const clearAllSessions = (userId = 'demo_user') =>
  api.delete(`/api/sessions/user/${userId}/all`)

export const getSessionDetail = (sessionId) =>
  api.get(`/api/sessions/detail/${sessionId}`)

// ── Reports ───────────────────────────────

export const downloadSessionReport = async (sessionId) => {
  const response = await axios.get(
    `${BASE_URL}/api/sessions/report/${sessionId}`,
    { responseType: 'blob', timeout: 30000 }
  )
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `kinetix_report_${sessionId}.pdf`)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

// ── Analysis ──────────────────────────────

export const analyzeFrame = (base64Frame) =>
  api.post('/api/analysis/analyze-frame', {
    frame: base64Frame,
  })

export const uploadVideo = (file, onProgress, exercise) => {
  const formData = new FormData()
  formData.append('file', file)
  const exParam = exercise ? `?exercise=${encodeURIComponent(exercise)}` : ''
  return api.post(`/api/analysis/upload-video${exParam}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,  // 10 min — TBAN processes every frame + skeleton overlay + FFmpeg
    onUploadProgress: (e) => {
      const pct = Math.round((e.loaded * 100) / (e.total || 1))
      onProgress?.(pct)
    },
  })
}

// ── Health ────────────────────────────────

export const getHealth = () => api.get('/health')

export default api
