"""
Intensity-based suggestions using ONLY free/open logic.
No paid API. Uses rep rate + session duration to compute suggestions.
"""

HYDRATION_RULES = [
    (lambda rpm, mins: mins > 5  and rpm > 20, 'Hydrate now — you have been working hard for 5+ minutes'),
    (lambda rpm, mins: mins > 3  and rpm > 30, 'High intensity detected — take a sip of water'),
    (lambda rpm, mins: mins > 8,               'Long session — hydration break recommended'),
]

INTENSITY_RULES = [
    (lambda rpm, mins: rpm > 35, 'Very high intensity — consider a 30-second rest'),
    (lambda rpm, mins: rpm > 25, 'Good pace — keep going, you are doing great'),
    (lambda rpm, mins: rpm < 8 and mins > 1, 'Pace is slow — speed up for better results'),
]

MUSIC_SUGGESTIONS = {
    'high':   'High energy playlist recommended — try upbeat music at 140+ BPM',
    'medium': 'Moderate energy playlist — try music at 120–140 BPM',
    'low':    'Warm-up pace — try calm motivational music',
}


def get_suggestions(reps: int, duration_s: float, form_score_pct: float) -> dict:
    rpm  = round((reps / duration_s * 60) if duration_s > 0 else 0, 1)
    mins = round(duration_s / 60, 2)

    hydration_msg = None
    for rule, msg in HYDRATION_RULES:
        try:
            if rule(rpm, mins):
                hydration_msg = msg
                break
        except:
            continue

    intensity_msg = None
    for rule, msg in INTENSITY_RULES:
        try:
            if rule(rpm, mins):
                intensity_msg = msg
                break
        except:
            continue

    music_level = 'high' if rpm > 25 else 'medium' if rpm > 12 else 'low'

    continue_msg = None
    if form_score_pct > 70:
        continue_msg = f'Great form at {form_score_pct}% — keep pushing for {max(1, 3-int(mins))} more minutes'
    elif form_score_pct > 50:
        continue_msg = 'Form is acceptable — focus on depth and control'
    else:
        continue_msg = 'Focus on form before adding speed — quality over quantity'

    return {
        'hydration':    hydration_msg or 'Stay hydrated throughout your session',
        'intensity':    intensity_msg or 'Maintaining good pace',
        'music_level':  music_level,
        'music_msg':    MUSIC_SUGGESTIONS[music_level],
        'continue_msg': continue_msg,
        'rpm':          rpm,
    }
