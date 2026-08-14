import cv2
import mediapipe as mp
import numpy as np
import os
import uuid
import subprocess
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
from collections import Counter, defaultdict
from pathlib import Path
from .angle_engine import compute_all_angles
from .rep_counter import RepCounter
from .form_checker import check_form
from .suggestions import get_suggestions

MODEL_PATH = str(Path(__file__).parent / 'pose_landmarker_lite.task')

VIDEOS_DIR = str(Path(__file__).parent.parent / 'static' / 'videos')
os.makedirs(VIDEOS_DIR, exist_ok=True)

# MediaPipe skeleton connections (pairs of landmark indices)
POSE_CONNECTIONS = [
    (11, 12), (11, 13), (13, 15), (12, 14), (14, 16),
    (11, 23), (12, 24), (23, 24),
    (23, 25), (25, 27), (27, 29), (29, 31), (27, 31),
    (24, 26), (26, 28), (28, 30), (30, 32), (28, 32),
    (0, 1), (1, 2), (2, 3), (3, 7),
    (0, 4), (4, 5), (5, 6), (6, 8),
    (9, 10),
]

KEY_ANGLE_JOINTS = {
    'knee_left':  25,
    'knee_right': 26,
    'hip_left':   23,
    'elbow_left': 13,
}


def _draw_skeleton(frame: np.ndarray, landmarks: list, form_info: dict,
                   angles: dict, rep_count: int, state: str, form_pct: float, exercise: str) -> np.ndarray:
    """Draw skeleton, joint dots, angle text, and HUD onto the frame."""
    h, w = frame.shape[:2]

    def lm_px(idx):
        lm = landmarks[idx]
        return int(lm['x'] * w), int(lm['y'] * h)

    def visible(idx):
        return landmarks[idx].get('visibility', 0) > 0.3

    # Draw connections — green (as requested)
    for a_idx, b_idx in POSE_CONNECTIONS:
        if a_idx >= len(landmarks) or b_idx >= len(landmarks):
            continue
        if not visible(a_idx) or not visible(b_idx):
            continue
        cv2.line(frame, lm_px(a_idx), lm_px(b_idx), (0, 255, 120), 2, cv2.LINE_AA)

    # Draw joint dots — smaller yellow dots with thin outline, excluding the face
    for i, lm in enumerate(landmarks):
        if i < 11 or not visible(i):
            continue
        x, y = int(lm['x'] * w), int(lm['y'] * h)
        cv2.circle(frame, (x, y), 3, (0, 255, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (x, y), 3, (0, 80, 80), 1, cv2.LINE_AA)

    # Draw angle values directly at key joints (yellow)
    for joint_name, lm_idx in KEY_ANGLE_JOINTS.items():
        if lm_idx >= len(landmarks) or not visible(lm_idx):
            continue
        val = angles.get(joint_name)
        if val is None:
            continue
        x, y = int(landmarks[lm_idx]['x'] * w), int(landmarks[lm_idx]['y'] * h)
        cv2.putText(frame, f"{int(val)}", (x + 8, y - 6),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.46, (0, 255, 255), 1, cv2.LINE_AA)

    # HUD — top bar
    bar_h = 44
    overlay = frame.copy()
    cv2.rectangle(overlay, (0, 0), (w, bar_h), (0, 0, 0), -1)
    cv2.addWeighted(overlay, 0.55, frame, 0.45, 0, frame)

    # Rep counter + state (top left)
    hud_text = f"REPS: {rep_count}  STATE: {state}"
    cv2.putText(frame, hud_text, (10, 28),
                cv2.FONT_HERSHEY_SIMPLEX, 0.72, (0, 255, 180), 2, cv2.LINE_AA)

    # Form score % (top right)
    score_color = (0, 220, 100) if form_pct > 65 else (0, 180, 255) if form_pct > 40 else (0, 80, 255)
    cv2.putText(frame, f"{form_pct:.0f}% FORM", (w - 130, 28),
                cv2.FONT_HERSHEY_SIMPLEX, 0.60, score_color, 1, cv2.LINE_AA)

    # Coaching text — bottom HUD bar (raised by 50px to clear video controls)
    feedback = form_info.get('feedback', '')
    if feedback:
        # Green if good, Red/Orange if bad
        fb_color = (0, 255, 120) if form_info.get('is_correct') else (60, 120, 255)
        bottom_overlay = frame.copy()
        
        bar_y_start = h - 86
        bar_y_end = h - 50
        cv2.rectangle(bottom_overlay, (0, bar_y_start), (w, bar_y_end), (0, 0, 0), -1)
        cv2.addWeighted(bottom_overlay, 0.5, frame, 0.5, 0, frame)
        cv2.putText(frame, feedback, (10, bar_y_end - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, fb_color, 1, cv2.LINE_AA)

    return frame


def run_nexus_analysis(video_path: str, exercise: str) -> dict:
    # Read model as bytes — avoids MediaPipe path resolution bug on Windows
    with open(MODEL_PATH, 'rb') as f:
        model_data = f.read()

    base_opts = mp_python.BaseOptions(model_asset_buffer=model_data)
    opts = vision.PoseLandmarkerOptions(
        base_options=base_opts,
        output_segmentation_masks=False,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
        running_mode=vision.RunningMode.VIDEO,
    )
    landmarker = vision.PoseLandmarker.create_from_options(opts)

    cap = cv2.VideoCapture(video_path)
    fps    = cap.get(cv2.CAP_PROP_FPS) or 25.0
    width  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)  or 640)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 480)

    # Prepare annotated video writer (raw avi — will be re-encoded by ffmpeg)
    video_id    = uuid.uuid4().hex[:12]
    raw_path    = os.path.join(VIDEOS_DIR, f"nexus_{video_id}_raw.avi")
    h264_path   = os.path.join(VIDEOS_DIR, f"nexus_{video_id}_h264.mp4")
    annotated_url = f"/static/videos/nexus_{video_id}_h264.mp4"

    writer = cv2.VideoWriter(
        raw_path,
        cv2.VideoWriter_fourcc(*'XVID'),
        fps, (width, height),
    )

    rep_counter   = RepCounter(exercise)
    angle_series  = defaultdict(list)
    timestamps_s  = []
    feedback_list = []
    form_ok_list  = []
    alarm_events  = []
    rep_frame_idx = []
    frame_idx     = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        ts_ms  = int((frame_idx / fps) * 1000)
        rgb    = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = landmarker.detect_for_video(mp_img, ts_ms)

        if result.pose_landmarks:
            lms = [{'x': lm.x, 'y': lm.y, 'z': lm.z, 'visibility': lm.visibility}
                   for lm in result.pose_landmarks[0]]
            angles    = compute_all_angles(lms)
            form_info = check_form(exercise, angles)
            _, _, done, state_changed = rep_counter.update(angles)

            for k, v in angles.items():
                angle_series[k].append(v)
            t = round(ts_ms / 1000.0, 3)
            timestamps_s.append(t)
            feedback_list.append(form_info['feedback'])
            form_ok_list.append(form_info['is_correct'])

            if form_info['trigger_alarm']:
                alarm_events.append({
                    'time': t,
                    'message': form_info['feedback'],
                    'severity': form_info['severity'],
                    'correctives': form_info['correctives'],
                })



            if done:
                rep_frame_idx.append(len(form_ok_list) - 1)

            # Draw skeleton + HUD overlay
            form_pct = round((sum(form_ok_list) / len(form_ok_list) * 100), 1)
            frame = _draw_skeleton(frame, lms, form_info, angles,
                                   rep_counter.count, rep_counter.state, form_pct, exercise)

        writer.write(frame)
        frame_idx += 1

    cap.release()
    writer.release()
    landmarker.close()

    # Re-encode to H.264 MP4 for browser playback
    try:
        subprocess.run([
            "ffmpeg", "-y", "-i", raw_path,
            "-c:v", "libx264", "-preset", "ultrafast",
            "-crf", "18", "-pix_fmt", "yuv420p",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-movflags", "+faststart", "-an",
            h264_path,
        ], check=True, capture_output=True, timeout=120)
    except Exception as e:
        print(f"[Nexus] FFmpeg re-encode failed: {e}")
        annotated_url = ""
    finally:
        if os.path.exists(raw_path):
            os.remove(raw_path)

    # ── Compute results ────────────────────────────────────────────
    total_reps     = rep_counter.count
    duration_s     = round(timestamps_s[-1], 1) if timestamps_s else 0
    intensity_rpm  = round((total_reps / duration_s * 60) if duration_s > 0 else 0, 1)
    form_score_pct = round((sum(form_ok_list) / len(form_ok_list) * 100) if form_ok_list else 0, 1)
    grade = 'A' if form_score_pct > 80 else 'B' if form_score_pct > 60 else 'C'

    # ── Activity Validation ──────────────────────────────────────
    # Check if the video actually contains exercise movement.
    # If 0 reps AND no significant joint movement, flag as Unknown Activity.
    is_valid_exercise = True
    primary_joint = ('elbow_left'
                     if any(x in exercise.lower() for x in ['push', 'pull', 'curl'])
                     else 'knee_left')
    
    joint_angles = angle_series.get(primary_joint, [])
    if joint_angles:
        angle_range = max(joint_angles) - min(joint_angles)
    else:
        angle_range = 0
    
    # No reps + minimal joint movement = NOT an exercise video
    if total_reps == 0 and angle_range < 20:
        is_valid_exercise = False
        exercise = "Unknown Activity"
        form_score_pct = 0
        grade = "N/A"
        print(f"[Nexus] Activity rejected: 0 reps, angle range={angle_range:.1f}° — not a recognized exercise")

    boundaries = [0] + rep_frame_idx + [len(form_ok_list)]
    per_rep = []
    for i in range(1, total_reps + 1):
        sl  = form_ok_list[boundaries[i - 1]:boundaries[i]]
        acc = round(sum(sl) / len(sl) * 100, 1) if sl else 0
        per_rep.append({'rep': i, 'accuracy': acc, 'status': 'GOOD' if acc > 50 else 'NEEDS DEPTH'})

    rom_data = [{'time': t, 'angle': a}
                for t, a in zip(timestamps_s, angle_series.get(primary_joint, []))]

    suggestions = get_suggestions(total_reps, duration_s, form_score_pct)
    
    if not is_valid_exercise:
        suggestions = "No recognized exercise detected in this video. Please upload a video of Body Weight Squats, Lunges, Push Ups, or Pull Ups."

    # Display alarms: unique by message (for the red panel in the UI)
    seen_msgs = set()
    display_alarms = []
    for ev in alarm_events:
        if ev['message'] not in seen_msgs:
            seen_msgs.add(ev['message'])
            display_alarms.append(ev)

    # Voice alarms: one per 3-second window (for TTS during video playback)
    voice_alarms = []
    last_voice_t = -999
    for ev in alarm_events:
        if ev['time'] - last_voice_t >= 3.0:
            voice_alarms.append(ev)
            last_voice_t = ev['time']

    return {
        'engine':   'nexus',
        'exercise': exercise,
        'video_url': annotated_url,
        'is_valid_exercise': is_valid_exercise,
        'summary': {
            'total_reps':     total_reps,
            'duration_s':     duration_s,
            'intensity_rpm':  intensity_rpm,
            'form_score_pct': form_score_pct,
            'grade':          grade,
        },
        'per_rep':               per_rep,
        'feedback_distribution': dict(Counter(feedback_list)),
        'rom_data':              rom_data,
        'primary_joint':         primary_joint,
        'all_angles_series':     {k: list(v) for k, v in angle_series.items()},
        'timestamps_s':          timestamps_s,
        'alarm_events':          display_alarms,
        'voice_alarms':          voice_alarms,
        'suggestions':           suggestions,
    }
