"""
KinetiX — MediaPipe Pose Extractor
Extracts 33 body landmarks from a BGR frame using MediaPipe Pose.
Runs on CPU (MediaPipe does not use CUDA).
"""

import mediapipe as mp  # type: ignore
import numpy as np  # type: ignore
import cv2  # type: ignore
from typing import Optional


class PoseExtractor:
    def __init__(self, mode="live"):
        # Live mode MUST use the lightweight model (0) for zero-latency tracking.
        # Offline mode uses the heavy/accurate model (2) since speed doesn't matter.
        complexity = 2 if mode == "offline" else 0
        min_conf = 0.3 if mode == "offline" else 0.5
        
        self.mp_pose = mp.solutions.pose
        self.pose = self.mp_pose.Pose(
            static_image_mode=(mode == "offline"),
            model_complexity=complexity,
            min_detection_confidence=min_conf,
            min_tracking_confidence=min_conf,
        )

    def extract(self, frame) -> Optional[dict]:
        """
        Extract 33 pose landmarks from a BGR frame.

        Args:
            frame: BGR numpy array

        Returns:
            dict with "landmarks" list of 33 {x, y, z, visibility} dicts,
            or None if no pose detected.
        """
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = self.pose.process(rgb)

        if not result.pose_landmarks:
            return None

        landmarks = [
            {
                "x": lm.x,
                "y": lm.y,
                "z": lm.z,
                "visibility": lm.visibility,
            }
            for lm in result.pose_landmarks.landmark
        ]
        return {"landmarks": landmarks}
