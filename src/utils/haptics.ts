/**
 * Vibrations, like a native app's haptics. Used sparingly (the native-feel guide's advice): a
 * short tick to confirm something was saved, and a buzz when a cooking timer goes off. Works on
 * Android browsers; iOS has no Vibration API, so there it's silently skipped.
 */

/** Long enough to feel, short enough to read as a tick rather than a buzz. */
export const CONFIRM_VIBRATION_MS = 12;

/** A finished timer: three firm pulses, repeated by the alarm while it rings. */
export const ALARM_VIBRATION_PATTERN = [200, 100, 200, 100, 200];

type Vibrator = { vibrate?: (pattern: number | number[]) => boolean };

const defaultNavigator = (): Vibrator | undefined => (typeof navigator === 'undefined' ? undefined : navigator);

function vibrate(pattern: number | number[], nav: Vibrator | undefined): boolean {
	if (!nav || typeof nav.vibrate !== 'function') return false;
	try {
		return nav.vibrate(pattern);
	} catch {
		return false;
	}
}

/** Vibrates briefly where supported. Returns whether a vibration was started. */
export function confirmHaptic(nav: Vibrator | undefined = defaultNavigator()): boolean {
	return vibrate(CONFIRM_VIBRATION_MS, nav);
}

/** Buzzes for a finished timer where supported. Returns whether a vibration was started. */
export function alarmHaptic(nav: Vibrator | undefined = defaultNavigator()): boolean {
	return vibrate(ALARM_VIBRATION_PATTERN, nav);
}

/** Stops any vibration in progress. */
export function stopHaptic(nav: Vibrator | undefined = defaultNavigator()): boolean {
	return vibrate(0, nav);
}
