"""
KinetiX — Analysis Router
Endpoints for video upload analysis and single-frame analysis.
"""

from fastapi import APIRouter, Request, UploadFile, File, WebSocket, WebSocketDisconnect, HTTPException
import tempfile
import os
import uuid
import base64
import json
import time
import numpy as np
import cv2
from pathlib import Path

router = APIRouter()

# Directory to store converted playback videos
VIDEOS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "static", "videos")
os.makedirs(VIDEOS_DIR, exist_ok=True)


def _convert_to_mp4(src_path: str) -> str:
    """Convert any video to browser-playable MP4 (H.264) using FFmpeg."""
    import subprocess
    video_id = uuid.uuid4().hex[:12]
    out_path = os.path.join(VIDEOS_DIR, f"{video_id}.mp4")

    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", src_path,
                "-c:v", "libx264",
                "-preset", "ultrafast",
                "-crf", "23",
                "-pix_fmt", "yuv420p",
                "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                "-movflags", "+faststart",
                "-an",  # no audio needed for exercise videos
                out_path,
            ],
            check=True,
            capture_output=True,
            timeout=60,
        )
        return f"/static/videos/{video_id}.mp4"
    except Exception as e:
        print(f"FFmpeg conversion failed: {e}")
        return ""


def _draw_skeleton_on_video(src_path: str, frame_data: list = None) -> str:
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision
    from pathlib import Path
    
    # We reuse the model from nexus
    NEXUS_POSE_MODEL = str(Path(__file__).parent.parent / 'nexus' / 'pose_landmarker_lite.task')
    with open(NEXUS_POSE_MODEL, 'rb') as f:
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
    
    cap = cv2.VideoCapture(src_path)
    import math
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or fps <= 0 or math.isnan(fps):
        fps = 25.0
        
    width  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)  or 640)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 480)
    
    # Make sure dimensions are strictly paired (even numbers) for VideoWriter
    width = width - (width % 2)
    height = height - (height % 2)
    if width <= 0: width = 640
    if height <= 0: height = 480
    
    import uuid
    import os
    unique_name = f"tban_{uuid.uuid4().hex[:8]}_skel.avi"
    VIDEOS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "static", "videos")
    out_path = os.path.join(VIDEOS_DIR, unique_name)
    
    writer = cv2.VideoWriter(
        out_path,
        cv2.VideoWriter_fourcc(*'XVID'),
        fps, (width, height),
    )
    
    POSE_CONNECTIONS = [
        [11,12],[11,13],[13,15],[12,14],[14,16],
        [11,23],[12,24],[23,24],
        [23,25],[25,27],[27,29],[29,31],[27,31],
        [24,26],[26,28],[28,30],[30,32],[28,32],
        [15,17],[15,19],[17,19],[16,18],[16,20],[18,20],
    ]
    
    frame_idx = 0
    while True:
        ret, frame = cap.read()
        if not ret or frame is None: break
        
        # Ensure frame matches exact writer dimensions
        if frame.shape[1] != width or frame.shape[0] != height:
            frame = cv2.resize(frame, (width, height))
            
        if frame_data and frame_idx < len(frame_data):
            fd = frame_data[frame_idx]
            lms = fd.get('landmarks', [])
            
            if lms and len(lms) >= 33:
                def lm_px(idx):
                    return (int(lms[idx]['x'] * width), int(lms[idx]['y'] * height))
                
                def visible(idx):
                    return lms[idx].get('visibility', 0.0) > 0.3
                
                # Draw green lines
                for a_idx, b_idx in POSE_CONNECTIONS:
                    if visible(a_idx) and visible(b_idx):
                        cv2.line(frame, lm_px(a_idx), lm_px(b_idx), (0, 255, 120), 2, cv2.LINE_AA)
                
                # Draw yellow dots (excluding face)
                for i, lm in enumerate(lms):
                    if i < 11 or not visible(i): continue
                    x, y = lm_px(i)
                    cv2.circle(frame, (x, y), 3, (0, 255, 255), -1, cv2.LINE_AA)
                    cv2.circle(frame, (x, y), 3, (0, 80, 80),  1, cv2.LINE_AA)
            
            # Draw HUD from frame_data if provided
            if frame_data and frame_idx < len(frame_data):
                fd = frame_data[frame_idx]
                r_count = fd.get('nexus_reps')
                r_state = fd.get('nexus_state', '')
                r_feed  = fd.get('nexus_feedback', '')
                
                # Text logic
                if r_count is not None or r_state:
                    hud_text = f"REPS: {r_count}   STATE: {r_state}"
                    cv2.putText(frame, hud_text, (20, 35),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 180), 2, cv2.LINE_AA)
                if r_feed:
                    cv2.putText(frame, r_feed, (20, height - 30),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 255, 120), 1, cv2.LINE_AA)

            writer.write(frame)
            frame_idx += 1
            
    cap.release()
    writer.release()
    return out_path

@router.post("/upload-video")
async def upload_video(request: Request, file: UploadFile = File(...), exercise: str = ""):
    """
    Upload a video file for full exercise analysis.
    Returns aggregated form scores, rep count, joint risks, coaching,
    and a browser-playable video_url (converted to MP4).
    """
    from ai.inference_pipeline import KinetiXPipeline
    # Instantiate the heavy model specifically for offline offline videos
    # This ensures maximum accuracy and prevents MediaPipe from skipping poses
    pipeline = KinetiXPipeline(mode="offline")

    suffix = ".avi" if file.filename and file.filename.endswith(".avi") else ".mp4"

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix, mode="wb") as tmp:
        content = await file.read()
        os.write(tmp.fileno(), content)
        tmp_path = tmp.name

    skel_path = None
    try:
        # Give TBAN the user's explicit selection so it forces the analysis
        # context to the correct exercise (e.g. Pull Ups) rather than guessing
        user_exercise = exercise.strip() if exercise else ""
        
        # DO NOT TOUCH THE MODEL EXECUTION (TBAN) directly, just pass the override
        result = pipeline.process_video(tmp_path, exercise_override=user_exercise)
        
        from nexus.angle_engine import compute_all_angles
        from nexus.rep_counter import RepCounter
        from nexus.form_checker import check_form
        
        tban_exercise = result.get("summary", {}).get("exercise_class", "squat").lower()
        
        # Map user selection to rep counter key
        if user_exercise:
            ex_lower = user_exercise.lower()
            if "squat" in ex_lower:  exercise_name = "squat"
            elif "lunge" in ex_lower: exercise_name = "lunge"
            elif "push" in ex_lower:  exercise_name = "pushup"
            elif "pull" in ex_lower:  exercise_name = "pullup"
            elif "punch" in ex_lower: exercise_name = "punch"
            elif "basket" in ex_lower: exercise_name = "basketball"
            elif "bowl" in ex_lower:  exercise_name = "bowling"
            else:                     exercise_name = "squat"
        else:
            if "squat" in tban_exercise: exercise_name = "squat"
            elif "lunge" in tban_exercise: exercise_name = "lunge"
            elif "pull" in tban_exercise: exercise_name = "pullup"
            elif "push" in tban_exercise: exercise_name = "pushup"
            elif "punch" in tban_exercise: exercise_name = "punch"
            elif "basket" in tban_exercise: exercise_name = "basketball"
            elif "bowl" in tban_exercise: exercise_name = "bowling"
            else: exercise_name = "squat"
        
        print(f"[TBAN] User exercise: '{user_exercise}' | TBAN class: '{tban_exercise}' | Rep counter: '{exercise_name}'")
        
        rep_counter = RepCounter(exercise_name)
        rep_counter.DEBOUNCE_FRAMES = 3  # Lower debounce for offline videos (varied FPS)
        
        frame_count = 0
        for f_res in result.get("frame_results", []):
            raw_lms = f_res.get("landmarks", [])
            if raw_lms and len(raw_lms) >= 33:
                angles = compute_all_angles(raw_lms)
                reps, state, rep_done, joint_val = rep_counter.update(angles)
                feedback = check_form(exercise_name, angles).get('feedback', '')
                
                f_res["nexus_state"] = state
                f_res["nexus_reps"] = reps
                f_res["nexus_feedback"] = feedback
                
                # Debug: log angles every 50 frames
                if frame_count % 50 == 0 or rep_done:
                    kl = angles.get('knee_left', 0)
                    kr = angles.get('knee_right', 0)
                    print(f"  [Frame {frame_count}] knee_L={kl:.1f} knee_R={kr:.1f} joint_val={joint_val:.1f} state={state} reps={reps} {'*** REP!' if rep_done else ''}")
                frame_count += 1
                
        print(f"[TBAN] Final rep count: {rep_counter.count} | Final state: {rep_counter.state}")
                
        # Sync the final summary counter with Nexus strict counter
        if "summary" in result:
            result["summary"]["rep_count"] = rep_counter.count
            
            # Activity validation: if 0 reps and exercise is Unknown, flag it
            ex_class = result["summary"].get("exercise_class", "Unknown")
            if rep_counter.count == 0 and ex_class in ("Unknown", "Detecting..."):
                result["summary"]["exercise_class"] = "Unknown Activity"
                result["summary"]["avg_form_score"] = 0
                result["summary"]["coaching_summary"] = "No recognized exercise detected. Please upload a video of Body Weight Squats, Lunges, Push Ups, or Pull Ups."
                print(f"[TBAN] Activity rejected: 0 reps + Unknown class")

        # Sub-sample frame_results for frontend playback AFTER rep counting
        all_frames = result.get("frame_results", [])
        if len(all_frames) > 50:
            indices = [int(i * len(all_frames) / 50) for i in range(50)]
            result["frame_results"] = [all_frames[idx] for idx in indices]

        # Simply annotate the video with the Nexus purely visual skeleton AND the HUD text
        skel_path = _draw_skeleton_on_video(tmp_path, all_frames)

        # Convert the new skeleton video to browser-playable MP4
        video_url = _convert_to_mp4(skel_path)
        if video_url:
            result["video_url"] = video_url
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        if skel_path and os.path.exists(skel_path):
            os.unlink(skel_path)
            
    return result


@router.post("/analyze-frame")
async def analyze_frame(request: Request, body: dict):
    """
    Analyze a single base64-encoded frame.
    Used for REST-based analysis (alternative to WebSocket).
    """
    pipeline = request.app.state.pipeline

    frame_b64 = body.get("frame", "")
    if not frame_b64:
        return {"error": "No frame data provided"}

    try:
        img_bytes = base64.b64decode(frame_b64)
        nparr = np.frombuffer(img_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    except Exception as e:
        return {"error": f"Failed to decode frame: {str(e)}"}

    if frame is None:
        return {"error": "Invalid frame data — could not decode image"}

    return pipeline.process_frame(frame)


# ═══════════════════════════════════════════════════
# Nexus AI Engine — isolated from KinetiX TBAN pipeline
# ═══════════════════════════════════════════════════
from nexus.nexus_pipeline import run_nexus_analysis
from nexus.angle_engine import compute_all_angles
from nexus.rep_counter import RepCounter
from nexus.form_checker import check_form
from nexus.suggestions import get_suggestions
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

NEXUS_POSE_MODEL = str(Path(__file__).parent.parent / 'nexus' / 'pose_landmarker_lite.task')


@router.post("/nexus-upload-video")
async def nexus_upload_video(
    request: Request,
    file: UploadFile = File(...),
    exercise: str = "squat"
):
    """Nexus AI analysis engine — isolated from KinetiX TBAN pipeline."""
    suffix = ".mp4" if (file.filename or "").endswith(".mp4") else ".avi"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name
    try:
        result = run_nexus_analysis(tmp_path, exercise)
        # video_url is already set inside run_nexus_analysis (annotated skeleton video)
    except Exception as e:
        import traceback
        raise HTTPException(
            status_code=500,
            detail=f"Nexus failed: {str(e)}\n{traceback.format_exc()}"
        )
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
    return result



# At module level (outside the function) — create landmarker ONCE at startup
# This avoids creating a new MediaPipe instance every WebSocket connection
_nexus_landmarker = None

def _get_nexus_landmarker():
    global _nexus_landmarker
    if _nexus_landmarker is None:
        base_opts = mp_python.BaseOptions(model_asset_path=NEXUS_POSE_MODEL)
        opts = vision.PoseLandmarkerOptions(
            base_options=base_opts,
            output_segmentation_masks=False,
            min_pose_detection_confidence=0.5,
            min_pose_presence_confidence=0.5,
            min_tracking_confidence=0.5,
            running_mode=vision.RunningMode.IMAGE
        )
        _nexus_landmarker = vision.PoseLandmarker.create_from_options(opts)
    return _nexus_landmarker

@router.websocket("/nexus-live")
async def nexus_live_ws(ws: WebSocket):
    await ws.accept()
    await ws.send_json({"type": "connected", "engine": "nexus"})

    rep_counters  = {}
    session_start = None
    form_ok = total = 0
    processing = False   # backpressure flag — only process one frame at a time

    import time, asyncio

    try:
        while True:
            try:
                # Use wait_for with timeout — detects dropped connections
                raw = await asyncio.wait_for(ws.receive_text(), timeout=30.0)
            except asyncio.TimeoutError:
                # Send ping to keep connection alive
                try:
                    await ws.send_json({"type": "ping"})
                except:
                    break
                continue

            payload = json.loads(raw)

            # Handle pong from client
            if payload.get('type') == 'pong':
                continue

            if 'frame' not in payload:
                await ws.send_json({"type":"error","msg":"No frame"})
                continue

            # BACKPRESSURE: skip frame if still processing previous one
            if processing:
                await ws.send_json({"type":"busy"})
                continue

            processing = True
            exercise   = payload.get('exercise', 'squat')

            if exercise not in rep_counters:
                rep_counters[exercise] = RepCounter(exercise)

            if session_start is None:
                session_start = time.time()

            try:
                img_bytes = base64.b64decode(payload['frame'])
                nparr     = np.frombuffer(img_bytes, np.uint8)
                frame     = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                if frame is None:
                    await ws.send_json({"type":"error","msg":"Invalid frame"})
                    processing = False
                    continue

                rgb    = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                result = _get_nexus_landmarker().detect(mp_img)
                total += 1

                if not result.pose_landmarks:
                    await ws.send_json({"type":"no_pose"})
                    processing = False
                    continue

                lms = [{'x':lm.x,'y':lm.y,'z':lm.z,'visibility':lm.visibility}
                       for lm in result.pose_landmarks[0]]
                landmarks_out = [{'x':lm.x,'y':lm.y,'visibility':lm.visibility}
                                  for lm in result.pose_landmarks[0]]

                # Use bilateral angles for rep counting + form checking
                from ..nexus.angle_engine import compute_bilateral_angles
                angles    = compute_bilateral_angles(lms)
                form_info = check_form(exercise, angles)
                rep_count, state, rep_done, joint_val = rep_counters[exercise].update(angles)

                if form_info['is_correct']: form_ok += 1
                elapsed_s  = round(time.time() - session_start, 1)
                form_score = round(form_ok / max(1, total) * 100, 1)
                from ..nexus.suggestions import get_suggestions
                sugg = get_suggestions(rep_count, elapsed_s, form_score)

                await ws.send_json({
                    "type":          "result",
                    "engine":        "nexus",
                    "landmarks":     landmarks_out,
                    "angles":        angles,
                    "form_info":     form_info,
                    "rep_count":     rep_count,
                    "state":         state,           # "UP" or "DOWN"
                    "rep_done":      rep_done,
                    "joint_val":     round(joint_val, 1),
                    "form_score":    form_score,
                    "elapsed_s":     elapsed_s,
                    "suggestions":   sugg,
                    "trigger_alarm": form_info['trigger_alarm'],
                })

            except Exception as e:
                await ws.send_json({"type":"error","msg":str(e)})
            finally:
                processing = False

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"Nexus WS error: {e}")
