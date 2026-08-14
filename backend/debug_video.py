import cv2
from ai.inference_pipeline import KinetiXPipeline
from routers.analysis import compute_all_angles
from nexus.rep_counter import RepCounter

pipeline = KinetiXPipeline()
cap = cv2.VideoCapture('E:/AI pose Detection System/reps not gets count.mp4')
print('Video opened:', cap.isOpened())

rep_counter = RepCounter('squat')
frame_num = 0
found_pose = False

with open('debug_reps.txt', 'w') as f:
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret: break
        
        result = pipeline.process_frame(frame)
        if result.get('status') == 'ok':
            found_pose = True
            lms = result.get('landmarks', [])
            if lms and len(lms) >= 33:
                angles = compute_all_angles(lms)
                reps, state, rep_done, joint_val = rep_counter.update(angles)
                f.write(f'Frame {frame_num:03d} | Angle: {joint_val:5.1f} | State: {state.ljust(4)} | Reps: {reps}\n')
        else:
            f.write(f'Frame {frame_num:03d} | NO POSE\n')
            
        frame_num += 1

print('Processed frames:', frame_num)
print('Found any pose:', found_pose)
print('Final reps:', rep_counter.count)
