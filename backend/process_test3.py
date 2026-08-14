from nexus.rep_counter import RepCounter
from ai.angle_calculator import compute_angle
import mediapipe as mp
import cv2

mp_pose = mp.solutions.pose
pose = mp_pose.Pose(min_detection_confidence=0.5, min_tracking_confidence=0.5)
cap = cv2.VideoCapture('E:/AI pose Detection System/2.mp4')
rep_counter = RepCounter('squat')
frame_num = 0

with open('angles_log.txt', 'w') as f:
    f.write('Starting analysis...\n')
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret: break
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        res = pose.process(rgb)
        
        if res.pose_landmarks:
            lms = [{'x': lm.x, 'y': lm.y, 'z': lm.z, 'visibility': lm.visibility} for lm in res.pose_landmarks.landmark]
            angles = {}
            # compute left Knee
            hip = lms[23]; knee = lms[25]; ankle = lms[27]
            angles['knee_left'] = compute_angle([hip['x'], hip['y']], [knee['x'], knee['y']], [ankle['x'], ankle['y']])
            # compute right Knee
            hip = lms[24]; knee = lms[26]; ankle = lms[28]
            angles['knee_right'] = compute_angle([hip['x'], hip['y']], [knee['x'], knee['y']], [ankle['x'], ankle['y']])
            
            reps, state, rep_done, joint_val = rep_counter.update(angles)
            
            f.write(f'Frame {frame_num:03d} | Angle: {joint_val:5.1f} | State: {state.ljust(4)} | Reps: {reps}\n')
        frame_num += 1

    f.write(f'Final reps: {rep_counter.count}\n')
