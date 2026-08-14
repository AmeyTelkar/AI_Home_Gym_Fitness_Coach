import cv2
import mediapipe as mp

# Test 1: Standard model
pose1 = mp.solutions.pose.Pose(
    static_image_mode=True,
    model_complexity=2,
    min_detection_confidence=0.3,
    min_tracking_confidence=0.3,
)

cap = cv2.VideoCapture("E:/AI pose Detection System/check.mp4")
total = 0
detected = 0

while cap.isOpened():
    ret, frame = cap.read()
    if not ret:
        break
    total += 1
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    result = pose1.process(rgb)
    if result.pose_landmarks:
        detected += 1
        if detected <= 3:
            lms = result.pose_landmarks.landmark
            knee_l_vis = lms[25].visibility
            knee_r_vis = lms[26].visibility
            print(f"  Frame {total}: knee_L_vis={knee_l_vis:.2f} knee_R_vis={knee_r_vis:.2f}")

cap.release()
print(f"\nDirect MediaPipe: {detected}/{total} frames had pose detected")

# If no poses detected, try resizing frame
if detected == 0:
    print("\nRetrying with frame resize to 640px width...")
    cap2 = cv2.VideoCapture("E:/AI pose Detection System/check.mp4")
    det2 = 0
    tot2 = 0
    while cap2.isOpened():
        ret, frame = cap2.read()
        if not ret:
            break
        tot2 += 1
        h, w = frame.shape[:2]
        new_w = 640
        new_h = int(h * new_w / w)
        frame = cv2.resize(frame, (new_w, new_h))
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = pose1.process(rgb)
        if result.pose_landmarks:
            det2 += 1
    cap2.release()
    print(f"Resized MediaPipe: {det2}/{tot2} frames had pose detected")
