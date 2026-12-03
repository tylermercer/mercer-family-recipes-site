import { describe, it, expect, vi } from 'vitest';
import { ALARM_VIBRATION_PATTERN, CONFIRM_VIBRATION_MS, alarmHaptic, confirmHaptic, stopHaptic } from '@utils/haptics';

describe('confirmHaptic', () => {
	it('vibrates briefly where the Vibration API exists', () => {
		const vibrate = vi.fn(() => true);
		expect(confirmHaptic({ vibrate })).toBe(true);
		expect(vibrate).toHaveBeenCalledWith(CONFIRM_VIBRATION_MS);
	});

	it('reports when the browser declines to vibrate (e.g. no user gesture yet)', () => {
		expect(confirmHaptic({ vibrate: vi.fn(() => false) })).toBe(false);
	});

	it('does nothing without the Vibration API, as on iOS', () => {
		expect(confirmHaptic({})).toBe(false);
	});

	it('does nothing without a navigator', () => {
		expect(confirmHaptic(undefined)).toBe(false);
	});

	it('swallows errors from vibrate', () => {
		const vibrate = vi.fn(() => {
			throw new Error('blocked');
		});
		expect(confirmHaptic({ vibrate })).toBe(false);
	});

	it('keeps the vibration short', () => {
		expect(CONFIRM_VIBRATION_MS).toBeLessThanOrEqual(20);
	});
});

describe('alarmHaptic', () => {
	it('buzzes in a pattern where the Vibration API exists', () => {
		const vibrate = vi.fn(() => true);
		expect(alarmHaptic({ vibrate })).toBe(true);
		expect(vibrate).toHaveBeenCalledWith(ALARM_VIBRATION_PATTERN);
	});

	it('does nothing without the Vibration API or a navigator', () => {
		expect(alarmHaptic({})).toBe(false);
		expect(alarmHaptic(undefined)).toBe(false);
	});

	it('swallows errors from vibrate', () => {
		expect(
			alarmHaptic({
				vibrate: () => {
					throw new Error('blocked');
				},
			}),
		).toBe(false);
	});

	it('is a few pulses, not one long buzz', () => {
		expect(ALARM_VIBRATION_PATTERN.length).toBeGreaterThan(1);
		expect(Math.max(...ALARM_VIBRATION_PATTERN)).toBeLessThanOrEqual(400);
	});
});

describe('stopHaptic', () => {
	it('cancels vibration with a zero', () => {
		const vibrate = vi.fn(() => true);
		expect(stopHaptic({ vibrate })).toBe(true);
		expect(vibrate).toHaveBeenCalledWith(0);
	});

	it('does nothing without the Vibration API', () => {
		expect(stopHaptic({})).toBe(false);
	});
});
