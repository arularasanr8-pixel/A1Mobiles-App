/**
 * Safe Web Haptics / Vibration API utility for mobile devices and PWAs.
 * Provides subtle tactile feedback for UI events, animations, and taps.
 */

export const hapticPatterns = {
  /** Subtle light tap for button presses, screen touches, and micro-interactions (~12ms) */
  light: 12,
  /** Medium crisp pulse for selection toggles or confirmations (~22ms) */
  medium: 22,
  /** Light selection feedback (~15ms) */
  selection: 15,
  /** Success pattern for step completion and positive confirmations [18ms pulse, 50ms pause, 30ms pulse] */
  success: [18, 50, 30],
  /** Success / liquid settling finish pattern for animation completion [15ms pulse, 50ms pause, 25ms pulse] */
  completion: [15, 50, 25],
  /** Gentle double pulse for interactive liquid ripple effects */
  ripple: [10, 30, 12],
  /** Warning or error feedback pattern */
  warning: [30, 40, 30],
};

/**
 * Triggers a device vibration / haptic pulse if supported by the browser and device.
 * Gracefully ignores unsupported devices, restricted contexts, or errors.
 */
export function triggerHaptic(pattern: number | number[] = hapticPatterns.light): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
      return navigator.vibrate(pattern);
    }
  } catch (err) {
    // Fail silently in sandboxed iframes or unsupported environments
  }
  return false;
}
