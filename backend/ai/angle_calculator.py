"""
KinetiX — Unified Angle Calculator
SINGLE SOURCE OF TRUTH for joint angle computation.
Used by BOTH training (extract_keypoints.py) and inference (inference_pipeline.py).
Accepts both MediaPipe landmark objects (.x .y .visibility) and dicts ({"x":, "y":, "visibility":}).
"""

import numpy as np  # type: ignore

JOINT_NAMES = [
    "left_knee", "right_knee",
    "left_hip", "right_hip",
    "left_elbow", "right_elbow",
    "left_shoulder", "right_shoulder",
    "left_ankle", "right_ankle",
    "spine_lean", "hip_hinge",
]


def _get(lm, attr):
    """Unified accessor for landmark object or dict."""
    if isinstance(lm, dict):
        return lm[attr]
    return getattr(lm, attr)


def compute_angle(ax, ay, bx, by, cx, cy):
    """Compute angle at point B formed by rays BA and BC, in degrees."""
    v1 = np.array([ax - bx, ay - by])
    v2 = np.array([cx - bx, cy - by])
    cos_val = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-8)
    return float(np.degrees(np.arccos(np.clip(cos_val, -1.0, 1.0))))


def compute_angles(landmarks, prev_angles=None):
    """
    UNIFIED angle computation — accepts BOTH:
      - list of MediaPipe landmark objects (.x .y .visibility)
      - list of dicts {"x":, "y":, "visibility":}

    Returns normalized (12,) np.float32 array in range [0, 1].
    Uses prev_angles for temporal fill on low-visibility landmarks.

    Joint order:
      0  left_knee      1  right_knee
      2  left_hip       3  right_hip
      4  left_elbow     5  right_elbow
      6  left_shoulder  7  right_shoulder
      8  left_ankle     9  right_ankle
      10 spine_lean     11 hip_hinge
    """
    MIN_VIS = 0.4
    DEFAULT = 90.0

    def x(i):
        return _get(landmarks[i], "x")

    def y(i):
        return _get(landmarks[i], "y")

    def vis(i):
        return _get(landmarks[i], "visibility")

    def a3(ai, bi, ci):
        if float(min(vis(ai), vis(bi), vis(ci))) < MIN_VIS:
            return None
        return compute_angle(x(ai), y(ai), x(bi), y(bi), x(ci), y(ci))

    def midx(i, j):
        return (x(i) + x(j)) / 2

    def midy(i, j):
        return (y(i) + y(j)) / 2

    def midv(i, j):
        return float(min(vis(i), vis(j)))

    def spine_lean():
        hx = midx(23, 24)
        hy = midy(23, 24)
        hv = midv(23, 24)
        sx = midx(11, 12)
        sy = midy(11, 12)
        sv = midv(11, 12)
        if float(min(hv, sv)) < MIN_VIS:
            return None
        return compute_angle(hx, hy - 1.0, hx, hy, sx, sy)

    def hip_hinge():
        hx = midx(23, 24)
        hy = midy(23, 24)
        hv = midv(23, 24)
        if float(min(vis(11), vis(25), hv)) < MIN_VIS:
            return None
        return compute_angle(x(11), y(11), hx, hy, x(25), y(25))

    raw = [
        a3(23, 25, 27),  # 0  left_knee
        a3(24, 26, 28),  # 1  right_knee
        a3(11, 23, 25),  # 2  left_hip
        a3(12, 24, 26),  # 3  right_hip
        a3(11, 13, 15),  # 4  left_elbow
        a3(12, 14, 16),  # 5  right_elbow
        a3(13, 11, 23),  # 6  left_shoulder
        a3(14, 12, 24),  # 7  right_shoulder
        a3(25, 27, 31),  # 8  left_ankle
        a3(26, 28, 32),  # 9  right_ankle
        spine_lean(),    # 10 spine_lean
        hip_hinge(),     # 11 hip_hinge
    ]

    # Temporal fill — use prev value or DEFAULT
    result = []
    for i, v in enumerate(raw):
        if v is None:
            if prev_angles is not None:
                # prev_angles is normalized [0,1] → de-normalize to degrees
                result.append(float(prev_angles[i]) * 180.0)  # pyre-ignore
            else:
                result.append(DEFAULT)
        else:
            result.append(float(v))

    return np.array(result, dtype=np.float32) / 180.0
