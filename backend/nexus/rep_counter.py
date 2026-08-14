class RepCounter:
    """
    Robust rep counter with hysteresis and 5-frame debouncing.
    Uses min(left_joint, right_joint) to handle camera occlusion.
    A rep is counted ONLY when: INIT/UP → DOWN → UP (full cycle).
    """

    # Tuned thresholds for accurate rep counting
    # "down" = angle below which exercise is at bottom position
    # "up"   = angle above which exercise is at top/standing position
    # The gap between them is the "dead zone" to prevent noise
    THRESHOLDS = {
        'squat':  {
            'joint_left':  'knee_left',
            'joint_right': 'knee_right',
            'down':  150,   # Very relaxed depth (shallow squat)
            'up':    165,   # Standing straight
        },
        'lunge':  {
            'joint_left':  'knee_left',
            'joint_right': 'knee_right',
            'down':  150,   # Very relaxed depth
            'up':    160,
        },
        'pushup': {
            'joint_left':  'elbow_left',
            'joint_right': 'elbow_right',
            'down':  115,   # Half-pushup depth
            'up':    145,
        },
        'pullup': {
            'joint_left':  'elbow_left',
            'joint_right': 'elbow_right',
            'down':  90,
            'up':    140,
        },
        'punch': {
            'joint_left':  'elbow_left',
            'joint_right': 'elbow_right',
            'down':  120,   # Arm bent in guard
            'up':    160,   # Full punch extension
        },
        'basketball': {
            'joint_left':  'knee_left',
            'joint_right': 'knee_right',
            'down':  145,   # Knees bent preparing for shot
            'up':    165,   # Standing straight / airborne
        },
        'bowling': {
            'joint_left':  'knee_left',
            'joint_right': 'knee_right',
            'down':  140,   # Approach crouch/release
            'up':    165,   # Standing straight
        },
    }

    DEBOUNCE_FRAMES = 8   # must hold state for enough consecutive frames

    def __init__(self, exercise: str):
        ex = exercise.lower().replace('bodyweight','').replace('ups','up').strip()
        if   'squat' in ex: key = 'squat'
        elif 'lunge' in ex: key = 'lunge'
        elif 'push'  in ex: key = 'pushup'
        elif 'pull'  in ex: key = 'pullup'
        elif 'punch' in ex: key = 'punch'
        elif 'basket' in ex: key = 'basketball'
        elif 'bowl'  in ex: key = 'bowling'
        else:               key = 'squat'

        self.cfg          = self.THRESHOLDS[key]
        self.state        = 'UP'      # start assuming person is standing
        self.count        = 0
        self.pending      = None      # candidate next state
        self.pending_frames = 0       # how many consecutive frames in candidate

    def _get_joint_value(self, angles: dict) -> float:
        """
        Use min(left, right) to handle camera occlusion.
        If one side is occluded (angle=0), use the other side.
        """
        left  = angles.get(self.cfg['joint_left'],  180)
        right = angles.get(self.cfg['joint_right'], 180)

        # If one joint is clearly missing (angle near 0), use the other
        if left < 5:   return right
        if right < 5:  return left

        # Use minimum — ensures we detect the deeper bend
        return min(left, right)

    def update(self, angles: dict) -> tuple:
        """
        Returns: (rep_count, current_state, rep_just_completed, joint_value)
        Call this once per frame.
        """
        joint_val = self._get_joint_value(angles)
        rep_done  = False

        # Determine what state we WANT to be in based on current angle
        if joint_val < self.cfg['down']:
            candidate = 'DOWN'
        elif joint_val > self.cfg['up']:
            candidate = 'UP'
        else:
            candidate = None  # in transition zone — hold current state

        # Debounce: only change state after DEBOUNCE_FRAMES consecutive frames
        if candidate is not None and candidate != self.state:
            if candidate == self.pending:
                self.pending_frames += 1
                if self.pending_frames >= self.DEBOUNCE_FRAMES:
                    prev_state  = self.state
                    self.state  = candidate
                    self.pending = None
                    self.pending_frames = 0

                    # Rep completes when person returns to standing (DOWN → UP)
                    if prev_state == 'DOWN' and self.state == 'UP':
                        self.count += 1
                        rep_done = True
            else:
                # New candidate — reset debounce
                self.pending        = candidate
                self.pending_frames = 1
        else:
            # Stable — reset debounce counter
            if candidate == self.state:
                self.pending        = None
                self.pending_frames = 0

        return self.count, self.state, rep_done, joint_val
