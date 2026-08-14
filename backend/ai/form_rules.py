"""
KinetiX - Biomechanical Form Rules (Expert System)
Layer 2 of the two-layer architecture.
Entirely rule-based - no ML. Pure sport-science thresholds.
Evaluates joint angles against correct-form ranges for each exercise.
"""

import numpy as np  # type: ignore

JOINT_NAMES = [
    "left_knee", "right_knee", "left_hip", "right_hip",
    "left_elbow", "right_elbow", "left_shoulder", "right_shoulder",
    "left_ankle", "right_ankle", "spine_lean", "hip_hinge",
]

FITNESS_EXERCISE_CLASSES = [
    "BodyWeightSquats", "Lunges", "PushUps", "PullUps",
    "BenchPress", "HandstandPushups", "JumpingJack",
    "CleanAndJerk", "Punch", "Rowing", "TaiChi",
    "Basketball", "Bowling", "HorseRiding",
]

# Each entry: (min_angle_deg, max_angle_deg, error_if_below, error_if_above)
FORM_RULES = {
    "BodyWeightSquats": {
        "left_knee":  (70, 100, "knee_overextended", "insufficient_depth"),
        "right_knee": (70, 100, "knee_overextended", "insufficient_depth"),
        "left_hip":   (60, 100, "hip_too_closed", "insufficient_depth"),
        "right_hip":  (60, 100, "hip_too_closed", "insufficient_depth"),
        "spine_lean": (0, 25, "no_error", "excessive_forward_lean"),
        "hip_hinge":  (60, 100, "hip_too_closed", "hips_not_back"),
    },
    "Lunges": {
        "left_knee":  (80, 100, "knee_overextended", "insufficient_lunge_depth"),
        "right_knee": (80, 100, "knee_overextended", "insufficient_lunge_depth"),
        "left_hip":   (70, 110, "hip_flexor_tight", "insufficient_depth"),
        "right_hip":  (70, 110, "hip_flexor_tight", "insufficient_depth"),
        "spine_lean": (0, 15, "no_error", "forward_lean"),
    },
    "PushUps": {
        "left_elbow":     (80, 110, "elbow_flared", "insufficient_depth"),
        "right_elbow":    (80, 110, "elbow_flared", "insufficient_depth"),
        "left_shoulder":  (40, 70, "shoulder_forward", "shoulder_too_wide"),
        "right_shoulder": (40, 70, "shoulder_forward", "shoulder_too_wide"),
        "spine_lean":     (0, 10, "no_error", "hips_high"),
        "hip_hinge":      (170, 180, "hips_sagging", "hips_high"),
    },
    "PullUps": {
        "left_elbow":     (30, 90, "insufficient_pull", "over_flexed"),
        "right_elbow":    (30, 90, "insufficient_pull", "over_flexed"),
        "left_shoulder":  (30, 90, "shoulder_not_engaged", "over_pull"),
        "right_shoulder": (30, 90, "shoulder_not_engaged", "over_pull"),
    },
    "BenchPress": {
        "left_elbow":     (75, 100, "elbow_too_narrow", "elbow_flared"),
        "right_elbow":    (75, 100, "elbow_too_narrow", "elbow_flared"),
        "left_shoulder":  (40, 80, "shoulder_impingement", "too_wide"),
        "right_shoulder": (40, 80, "shoulder_impingement", "too_wide"),
        "spine_lean":     (0, 10, "no_error", "excessive_arch"),
    },
    "HandstandPushups": {
        "left_elbow":  (80, 110, "collapse_risk", "insufficient_depth"),
        "right_elbow": (80, 110, "collapse_risk", "insufficient_depth"),
        "spine_lean":  (0, 15, "no_error", "misalignment"),
    },
    "JumpingJack": {
        "left_shoulder":  (70, 150, "arm_not_raised", "no_error"),
        "right_shoulder": (70, 150, "arm_not_raised", "no_error"),
        "left_knee":      (150, 180, "knee_bent", "no_error"),
        "right_knee":     (150, 180, "knee_bent", "no_error"),
    },
    "CleanAndJerk": {
        "left_knee":      (60, 100, "knee_overextended", "insufficient_depth"),
        "right_knee":     (60, 100, "knee_overextended", "insufficient_depth"),
        "spine_lean":     (0, 20, "no_error", "excessive_lean"),
        "left_shoulder":  (70, 130, "early_arm_pull", "no_error"),
        "right_shoulder": (70, 130, "early_arm_pull", "no_error"),
    },
    "Punch": {
        "left_elbow":  (100, 170, "arm_not_extended", "no_error"),
        "right_elbow": (100, 170, "arm_not_extended", "no_error"),
        "spine_lean":  (0, 20, "no_error", "over_rotating"),
    },
    "Rowing": {
        "left_elbow":     (90, 150, "insufficient_pull", "over_pull"),
        "right_elbow":    (90, 150, "insufficient_pull", "over_pull"),
        "spine_lean":     (0, 30, "no_error", "excessive_lean"),
        "left_shoulder":  (60, 100, "shoulder_not_back", "over_retract"),
        "right_shoulder": (60, 100, "shoulder_not_back", "over_retract"),
    },
    "TaiChi": {
        "left_knee":      (130, 175, "excessive_bend", "no_error"),
        "right_knee":     (130, 175, "excessive_bend", "no_error"),
        "spine_lean":     (0, 15, "no_error", "excessive_lean"),
        "left_shoulder":  (60, 150, "arm_low", "no_error"),
        "right_shoulder": (60, 150, "arm_low", "no_error"),
    },
    "Basketball": {
        "left_knee":      (90, 160, "stance_too_low", "legs_too_straight"),
        "right_knee":     (90, 160, "stance_too_low", "legs_too_straight"),
        "left_elbow":     (60, 160, "elbow_too_tight", "no_error"),
        "right_elbow":    (60, 160, "elbow_too_tight", "no_error"),
        "left_shoulder":  (40, 150, "arm_low", "no_error"),
        "right_shoulder": (40, 150, "arm_low", "no_error"),
        "spine_lean":     (0, 25, "no_error", "excessive_forward_lean"),
    },
    "Bowling": {
        "left_knee":      (100, 170, "over_bent_front_knee", "legs_too_straight"),
        "right_knee":     (100, 170, "over_bent_front_knee", "legs_too_straight"),
        "left_shoulder":  (30, 120, "release_too_low", "arm_too_high"),
        "right_shoulder": (30, 120, "release_too_low", "arm_too_high"),
        "spine_lean":     (0, 30, "no_error", "excessive_forward_lean"),
        "hip_hinge":      (80, 160, "hip_too_closed", "no_error"),
    },
    "HorseRiding": {
        "left_knee":      (90, 150, "stirrup_too_short", "legs_too_straight"),
        "right_knee":     (90, 150, "stirrup_too_short", "legs_too_straight"),
        "left_hip":       (80, 140, "hip_too_closed", "hip_too_open"),
        "right_hip":      (80, 140, "hip_too_closed", "hip_too_open"),
        "spine_lean":     (0, 20, "no_error", "excessive_forward_lean"),
        "left_elbow":     (70, 130, "arms_too_tight", "arms_too_straight"),
        "right_elbow":    (70, 130, "arms_too_tight", "arms_too_straight"),
    },
}

ERROR_COACHING_CUES = {
    "knee_overextended":        "Bend your knees more - aim for 90 degrees at bottom.",
    "insufficient_depth":       "Go deeper - lower hips until thighs are parallel to floor.",
    "hip_too_closed":           "Open your hips - push them back as you lower down.",
    "excessive_forward_lean":   "Chest up, spine tall. Avoid leaning forward.",
    "hips_not_back":            "Push hips back further, like sitting into a chair.",
    "insufficient_lunge_depth": "Lower your back knee closer to the ground.",
    "hip_flexor_tight":         "Sink lower - stretch hip flexors through the movement.",
    "forward_lean":             "Keep torso upright, chest facing forward.",
    "elbow_flared":             "Keep elbows closer to body - about 45 degrees out.",
    "hips_high":                "Drop your hips - maintain a straight body line.",
    "hips_sagging":             "Engage your core - do not let hips drop.",
    "shoulder_forward":         "Pull shoulders back and down away from ears.",
    "shoulder_too_wide":        "Bring hands slightly closer, elbows at 45 degrees.",
    "insufficient_pull":        "Pull up higher - chin should clear the bar.",
    "over_flexed":              "Control the top - do not over-curl the arms.",
    "shoulder_not_engaged":     "Engage lats - pull shoulder blades down and together.",
    "over_pull":                "Ease back - slight over-pull detected.",
    "elbow_too_narrow":         "Widen grip slightly for better pressing mechanics.",
    "shoulder_impingement":     "Lower elbows more at the bottom of the press.",
    "too_wide":                 "Bring grip in slightly - too wide strains shoulders.",
    "excessive_arch":           "Reduce lower back arch - keep core tight.",
    "collapse_risk":            "Keep elbows vertical - do not let them flare out.",
    "misalignment":             "Stack hips over shoulders - maintain vertical line.",
    "arm_not_raised":           "Raise arms fully overhead on each rep.",
    "knee_bent":                "Keep legs straight during jumping jacks.",
    "excessive_lean":           "Keep spine upright - less torso lean.",
    "early_arm_pull":           "Keep arms straight longer - legs drive bar up first.",
    "arm_not_extended":         "Fully extend your punch - lock out the arm.",
    "over_rotating":            "Control rotation - do not over-twist torso.",
    "shoulder_not_back":        "Retract shoulder blades as you pull.",
    "over_retract":             "Ease up on retraction - slight over-squeeze.",
    "excessive_bend":           "Straighten knees slightly for better balance.",
    "arm_low":                  "Raise arms to proper position for this movement.",
    "stance_too_low":           "Rise up slightly - knees are too bent for this movement.",
    "legs_too_straight":        "Bend your knees more - stay athletic and ready.",
    "elbow_too_tight":          "Relax the arms slightly - elbows too tucked.",
    "over_bent_front_knee":     "Straighten your front knee a bit during approach.",
    "arm_too_high":             "Lower your release arm - keep the swing controlled.",
    "release_too_low":          "Raise your arm on release for better trajectory.",
    "stirrup_too_short":        "Lengthen stirrups - knees are too bent.",
    "hip_too_open":             "Close hips slightly - maintain a centered seat.",
    "arms_too_tight":           "Relax elbows - maintain soft contact with reins.",
    "arms_too_straight":        "Bend elbows slightly - keep elastic contact.",
    "no_error":                 "Good form! Keep it up.",
}


def evaluate_form(exercise_class: str, angles_normalized) -> dict:
    """
    Evaluate exercise form using rule-based biomechanical thresholds.

    Args:
        exercise_class: CamelCase exercise name (e.g. "BodyWeightSquats")
        angles_normalized: shape (12,) values in [0, 1], matching JOINT_NAMES order

    Returns:
        dict with: form_score, joint_risk, errors, coaching_cue, is_fitness_exercise
    """
    if exercise_class not in FITNESS_EXERCISE_CLASSES:
        return {
            "form_score": None,
            "joint_risk": {},
            "errors": [],
            "coaching_cue": (
                f"Activity recognized: {exercise_class}. "
                "Form analysis available for fitness exercises only."
            ),
            "is_fitness_exercise": False,
        }

    rules = FORM_RULES.get(exercise_class, {})
    joint_risk = {}
    errors = []

    for i, joint_name in enumerate(JOINT_NAMES):
        angle_deg = float(angles_normalized[i]) * 180.0

        if joint_name in rules:
            min_a, max_a, err_below, err_above = rules[joint_name]

            if angle_deg < float(min_a):
                dev = (float(min_a) - angle_deg) / max(float(min_a), 1.0)
                joint_risk[joint_name] = min(dev * 2.0, 1.0)
                if err_below != "no_error":
                    errors.append(err_below)
            elif angle_deg > float(max_a):
                dev = (angle_deg - float(max_a)) / max(180.0 - float(max_a), 1.0)
                joint_risk[joint_name] = min(dev * 2.0, 1.0)
                if err_above != "no_error":
                    errors.append(err_above)
            else:
                center = (float(min_a) + float(max_a)) / 2.0
                half = (float(max_a) - float(min_a)) / 2.0
                dev = abs(angle_deg - center) / max(half, 1.0)
                joint_risk[joint_name] = dev * 0.2
        else:
            joint_risk[joint_name] = 0.0

    penalty = sum(joint_risk.values()) * 15.0
    form_score = max(0.0, min(100.0, 100.0 - penalty))

    primary_error = errors[0] if errors else "no_error"
    coaching_cue = ERROR_COACHING_CUES.get(primary_error, "Focus on your form.")

    return {
        "form_score": round(float(form_score), 1),  # pyre-ignore
        "joint_risk": joint_risk,
        "errors": list(set(errors)),
        "coaching_cue": coaching_cue,
        "is_fitness_exercise": True,
    }
