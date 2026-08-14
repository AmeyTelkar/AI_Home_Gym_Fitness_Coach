import cv2
from ai.inference_pipeline import KinetiXPipeline
from nexus.angle_engine import compute_all_angles
from nexus.rep_counter import RepCounter

# Test with offline mode (heavy model)
pipeline = KinetiXPipeline(mode="offline")
result = pipeline.process_video("E:/AI pose Detection System/check.mp4")

if "error" in result:
    print("ERROR:", result["error"])
else:
    summary = result.get("summary", {})
    frames = result.get("frame_results", [])
    total = summary.get("total_frames_analyzed", 0)
    print(f"Total frames analyzed: {total}")
    print(f"Frame results returned: {len(frames)}")
    print(f"Exercise class: {summary.get('exercise_class')}")
    print(f"Rep count (scipy): {summary.get('rep_count')}")
    print(f"Avg form score: {summary.get('avg_form_score')}")

    # Check landmarks in frame_results
    has_lm = sum(1 for f in frames if f.get("landmarks") and len(f.get("landmarks", [])) >= 33)
    print(f"Frames with 33+ landmarks: {has_lm}/{len(frames)}")

    # Now test rep counter on ALL frame_results
    rc = RepCounter("squat")
    for i, f in enumerate(frames):
        lms = f.get("landmarks", [])
        if lms and len(lms) >= 33:
            angles = compute_all_angles(lms)
            reps, state, done, jv = rc.update(angles)
            kl = angles.get("knee_left", 0)
            kr = angles.get("knee_right", 0)
            if i % 20 == 0 or done:
                tag = "*** REP!" if done else ""
                print(f"  Frame {i}: knee_L={kl:.1f} knee_R={kr:.1f} jv={jv:.1f} state={state} reps={reps} {tag}")
    print(f"\nFinal rep count from RepCounter: {rc.count}")
    print(f"Final state: {rc.state}")
