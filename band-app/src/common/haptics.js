/**
 * NAVI Band 10 Haptic Engine — wraps @system.vibrator with distinct directional patterns
 * so the user can feel Left vs Right vs U-Turn vs Arrival without looking down.
 */

let vibrator = null;
try {
  // Dynamic require/import safe for both Xiaomi Vela runtime and Node/Browser simulator
  vibrator = require('@system.vibrator');
} catch (_) {
  vibrator = null;
}

export const HAPTIC_PATTERNS = Object.freeze({
  left:       { duration: 120, interval: 100, count: 2, label: '2x Short (Left Turn)' },
  right:      { duration: 320, interval: 0,   count: 1, label: '1x Long (Right Turn)' },
  uturn:      { duration: 100, interval: 80,  count: 3, label: '3x Rapid (U-Turn)' },
  roundabout: { duration: 180, interval: 120, count: 2, label: '2x Medium (Roundabout)' },
  early:      { duration: 75,  interval: 0,   count: 1, label: '1x Tap (Upcoming Turn)' },
  arrive:     { duration: 220, interval: 140, count: 3, label: '3x Pulse (Arrived)' },
  warn:       { duration: 260, interval: 160, count: 2, label: '2x Heavy (Warning/Reroute)' }
});

export function triggerHaptic(cue, enabled = true, onVisualFeedback = null) {
  if (!enabled || !cue) return false;
  const pattern = HAPTIC_PATTERNS[cue];
  if (!pattern) return false;

  if (typeof onVisualFeedback === 'function') {
    onVisualFeedback(cue, pattern);
  }

  if (vibrator && typeof vibrator.start === 'function') {
    try {
      vibrator.start({
        duration: pattern.duration,
        interval: pattern.interval,
        count: pattern.count
      });
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}
