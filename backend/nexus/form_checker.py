FORM_RULES = {
    'squat': [
        # Check at BOTTOM of movement (when knee_bilateral < 155)
        (lambda a: a.get('knee_bilateral', 180) > 130 and a.get('knee_bilateral', 180) < 155,
         'Go deeper - bend your knees more',        'knee_depth',   'HIGH',   'Go lower'),
        (lambda a: a.get('knee_bilateral', 180) < 60,
         'Too deep - ease up slightly',             'knee_deep',    'MEDIUM', 'Ease up'),
        (lambda a: a.get('hip_bilateral',  180) < 50,
         'Keep your back straight - chest up',     'back_lean',    'HIGH',   'Keep your back straight'),
        (lambda a: a.get('knee_bilateral', 180) >= 130 and a.get('hip_bilateral', 180) >= 50,
         'Good form - keep going',                 'none',         'GOOD',   'Good form'),
    ],
    'lunge': [
        (lambda a: a.get('knee_bilateral', 180) > 120 and a.get('knee_bilateral', 180) < 145,
         'Lower your back knee toward the floor',   'lunge_depth',  'HIGH',   'Go lower'),
        (lambda a: a.get('hip_bilateral',  180) < 55,
         'Stand more upright - chest forward',     'back_lean',    'MEDIUM', 'Keep your back straight'),
        (lambda a: a.get('knee_bilateral', 180) >= 120 and a.get('hip_bilateral', 180) >= 55,
         'Good lunge form',                        'none',         'GOOD',   'Good form'),
    ],
    'pushup': [
        (lambda a: a.get('elbow_bilateral', 180) > 120 and a.get('elbow_bilateral', 180) < 145,
         'Go lower - chest should nearly touch',   'elbow_depth',  'HIGH',   'Go lower'),
        (lambda a: a.get('hip_bilateral',   180) < 160,
         'Keep your hips level - no sagging',      'hip_sag',      'HIGH',   'Keep your back straight'),
        (lambda a: a.get('elbow_bilateral', 180) >= 120 and a.get('hip_bilateral', 180) >= 160,
         'Good push-up form',                      'none',         'GOOD',   'Good form'),
    ],
    'pullup': [
        (lambda a: a.get('elbow_bilateral', 180) > 110,
         'Pull higher - chin should clear the bar','pull_height',  'HIGH',   'Pull higher'),
        (lambda a: a.get('shoulder_bilateral',180) < 35,
         'Engage your lats - squeeze shoulder blades','lat_engage', 'MEDIUM', 'Engage your lats'),
        (lambda a: a.get('elbow_bilateral', 180) <= 110 and a.get('shoulder_bilateral',180) >= 35,
         'Good pull-up form',                      'none',         'GOOD',   'Good form'),
    ],
}

CORRECTIVE_MEASURES = {
    'knee_depth':   ['Squat to a box to learn depth', 'Practice goblet squats', 'Stretch hip flexors daily'],
    'knee_deep':    ['Control your descent', 'Focus on knees tracking over toes'],
    'back_lean':    ['Strengthen core with planks', 'Practice wall squats', 'Keep chest up throughout'],
    'lunge_depth':  ['Hold a wall for balance', 'Do split squats for hip flexibility'],
    'elbow_depth':  ['Do slow negatives - 3 seconds down', 'Start on knees to build strength'],
    'hip_sag':      ['Strengthen core with dead bugs', 'Practice plank holds'],
    'pull_height':  ['Use resistance band assistance', 'Do dead hangs to build grip'],
    'lat_engage':   ['Practice scapular retractions', 'Do band pull-aparts'],
    'none':         [],
}

def check_form(exercise: str, angles: dict) -> dict:
    ex  = exercise.lower().replace('bodyweight','').replace('ups','up').strip()
    key = 'squat' if 'squat' in ex else 'lunge' if 'lunge' in ex else \
          'pushup' if 'push' in ex else 'pullup' if 'pull' in ex else 'squat'

    for condition, feedback, error_key, severity, voice_cue in FORM_RULES.get(key, []):
        try:
            if condition(angles):
                return {
                    'feedback':      feedback,
                    'voice_cue':     voice_cue,        # short spoken phrase
                    'error_key':     error_key,
                    'severity':      severity,
                    'correctives':   CORRECTIVE_MEASURES.get(error_key, []),
                    'is_correct':    severity == 'GOOD',
                    'trigger_alarm': severity == 'HIGH',
                }
        except: continue

    return {
        'feedback':    'Good form',
        'voice_cue':   'Good form',
        'error_key':   None,
        'severity':    'GOOD',
        'correctives': [],
        'is_correct':  True,
        'trigger_alarm': False,
    }
