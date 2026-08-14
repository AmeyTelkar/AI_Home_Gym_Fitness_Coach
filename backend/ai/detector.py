"""
KinetiX — YOLO Person Detector
Uses YOLOv8s for real-time person detection and cropping.
Runs on CUDA GPU for fast inference.
"""

from ultralytics import YOLO  # type: ignore
import numpy as np  # type: ignore
import cv2  # type: ignore


class YOLODetector:
    def __init__(self):
        self.model = YOLO("yolov8s.pt")
        self.model.to("cuda")

    def detect_person(self, frame):
        """
        Detect the largest person in the frame and return the cropped region.
        If no person detected, returns the original frame.

        Args:
            frame: BGR numpy array (H, W, 3)

        Returns:
            Cropped BGR numpy array containing the person
        """
        results = self.model(frame, classes=[0], conf=0.35, verbose=False)
        boxes = results[0].boxes

        if boxes is None or len(boxes) == 0:
            return frame

        xyxy = boxes.xyxy.cpu().numpy()
        areas = (xyxy[:, 2] - xyxy[:, 0]) * (xyxy[:, 3] - xyxy[:, 1])
        best = xyxy[areas.argmax()]
        x1, y1, x2, y2 = int(best[0]), int(best[1]), int(best[2]), int(best[3])

        pad = 20
        h, w = frame.shape[:2]
        x1 = max(0, x1 - pad)
        y1 = max(0, y1 - pad)
        x2 = min(w, x2 + pad)
        y2 = min(h, y2 + pad)

        return frame[y1:y2, x1:x2]
