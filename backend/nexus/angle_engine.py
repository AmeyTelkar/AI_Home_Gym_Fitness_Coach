import numpy as np

JOINT_ANGLE_DEFINITIONS = [
    ('knee_left',      23, 25, 27),
    ('knee_right',     24, 26, 28),
    ('elbow_left',     11, 13, 15),
    ('elbow_right',    12, 14, 16),
    ('hip_left',       11, 23, 25),
    ('hip_right',      12, 24, 26),
    ('shoulder_left',  13, 11, 23),
    ('shoulder_right', 14, 12, 24),
]

def compute_angle(ax, ay, bx, by, cx, cy) -> float:
    v1 = np.array([ax-bx, ay-by])
    v2 = np.array([cx-bx, cy-by])
    n1, n2 = np.linalg.norm(v1), np.linalg.norm(v2)
    if n1 < 1e-6 or n2 < 1e-6: return 0.0
    return float(np.degrees(np.arccos(np.clip(np.dot(v1,v2)/(n1*n2), -1.0, 1.0))))

def compute_all_angles(landmarks: list) -> dict:
    angles = {}
    
    def safe_lm(idx):
        lm = landmarks[idx]
        if lm.get('visibility', 1) < 0.3:
            return None
        return lm

    for name, ai, bi, ci in JOINT_ANGLE_DEFINITIONS:
        a, b, c = safe_lm(ai), safe_lm(bi), safe_lm(ci)
        if a is None or b is None or c is None:
            angles[name] = 180.0
        else:
            angles[name] = round(compute_angle(a['x'],a['y'],b['x'],b['y'],c['x'],c['y']), 1)
    
    return angles

def compute_bilateral_angles(landmarks: list) -> dict:
    """
    Returns all 8 angles PLUS bilateral (min) values for rep counting.
    Handles occlusion: if one side landmark has visibility < 0.4, use other side.
    """
    raw = compute_all_angles(landmarks)

    def safe_min(left_key, right_key):
        lv = landmarks[{'knee_left':25,'knee_right':26,'elbow_left':13,'elbow_right':14,
                         'hip_left':23,'hip_right':24,'shoulder_left':11,'shoulder_right':12
                        }.get(left_key, 0)].get('visibility', 1)
        rv = landmarks[{'knee_left':25,'knee_right':26,'elbow_left':13,'elbow_right':14,
                         'hip_left':23,'hip_right':24,'shoulder_left':11,'shoulder_right':12
                        }.get(right_key, 0)].get('visibility', 1)
        l_angle = raw.get(left_key,  180)
        r_angle = raw.get(right_key, 180)

        if lv < 0.4 and rv >= 0.4: return r_angle   # left occluded
        if rv < 0.4 and lv >= 0.4: return l_angle   # right occluded
        if lv < 0.4 and rv < 0.4:  return 180        # both occluded — assume standing
        return min(l_angle, r_angle)                  # both visible — use minimum

    raw['knee_bilateral']     = safe_min('knee_left',     'knee_right')
    raw['elbow_bilateral']    = safe_min('elbow_left',    'elbow_right')
    raw['hip_bilateral']      = safe_min('hip_left',      'hip_right')
    raw['shoulder_bilateral'] = safe_min('shoulder_left', 'shoulder_right')

    return raw
