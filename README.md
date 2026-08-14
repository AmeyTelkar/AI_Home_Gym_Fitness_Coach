# AI Home Gym Fitness Coach - KinetiX

<div align="center">
  <img src="assets/1.png" width="32%" />
  <img src="assets/2.png" width="32%" />
  <img src="assets/3.png" width="32%" />
</div>

## 🎯 Objective
KinetiX is a real-time exercise form detection and coaching system designed to act as your personal AI biomechanical coach. Powered by a two-layer AI architecture, it tracks your movements, classifies exercises in real-time, and provides sport-science biomechanical feedback to ensure you maintain perfect form. Whether you are doing bodyweight squats, lunges, push-ups, or pull-ups, KinetiX provides actionable coaching cues to prevent injury and maximize workout efficiency.

## 🧠 Architecture & Methodology
Our two-layer AI architecture runs on a combination of CPU and GPU for optimal performance:

1. **Layer 1: Exercise Recognition (TBAN - Temporal Body-Angle Network)**
   - Utilizes Conv1D + Multi-Head Attention temporal classifiers.
   - Takes 30-frame sequences of 12 joint angles as input to predict the exercise class and confidence score.

2. **Layer 2: Biomechanical Form Analysis (Rule Engine)**
   - Hard-coded sport-science thresholds tailored for each exercise.
   - Evaluates per-joint risk, categorizes specific errors, and triggers mapped coaching cues.

## 🛠️ Tech Stack & Frameworks

- **Frontend:** React 18, Vite, TailwindCSS 3
- **Backend:** FastAPI, Python 3.11
- **Database:** MongoDB 7 (Motor Async)
- **Computer Vision & Pose Estimation:** YOLOv8s (GPU), MediaPipe (CPU)
- **AI Classification Engine:** PyTorch (GPU), TBAN (Temporal Body-Angle Network)
- **Analysis:** Scikit-learn, SciPy, NumPy
- **Utilities:** Docker, Uvicorn, Axios

## 🚀 Key Features
- **Real-time Form Analysis:** Connect your webcam and get immediate feedback on your posture via WebSocket.
- **Batch Video Upload:** Upload pre-recorded workout videos for deep analysis.
- **Session Tracking:** Save workout sessions, track repetitions, and monitor your long-term fitness statistics.
- **Audio Coaching:** Real-time voice feedback using the built-in TTS engine.

## 📂 Repository Structure
This repository contains the core application code:
- `/frontend/` — The React UI application.
- `/backend/` — The FastAPI backend, WebSockets, DB integrations, and AI inference pipeline.
- `/assets/` — UI design and demonstration images.

---
*Note: Training scripts, datasets, large model weights, and proprietary evaluation logs have been intentionally excluded from this repository.*
