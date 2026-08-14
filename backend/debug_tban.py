import cv2
from ai.inference_pipeline import KinetiXPipeline
from ai.angle_calculator import compute_angle

pipeline = KinetiXPipeline()
cap = cv2.VideoCapture('E:/AI pose Detection System/reps not gets count.mp4')
print('Opened video:', cap.isOpened())

min_angle = 180
max_angle = 0
classes = {}

while cap.isOpened():
    ret, frame = cap.read()
    if not ret: break
    
    res = pipeline.process_frame(frame)
    if res.get('status') == 'ok':
        ex_class = res.get('exercise_class')
        classes[ex_class] = classes.get(ex_class, 0) + 1
        
        # Check angle
        lms = res.get('landmarks', [])
        if len(lms) >= 33:
            hip = lms[23]; knee = lms[25]; ankle = lms[27]
            angle = compute_angle([hip['x'], hip['y']], [knee['x'], knee['y']], [ankle['x'], ankle['y']])
            if angle < min_angle: min_angle = angle
            if angle > max_angle: max_angle = angle

print('Min knee angle:', min_angle)
print('Max knee angle:', max_angle)
print('TBAN classes predicted:', classes)
