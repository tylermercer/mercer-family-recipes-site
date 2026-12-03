import { describe, it, expect, vi } from 'vitest';
import {
  MAX_TIMER_SECONDS,
  RING_DURATION_MS,
  TIMERS_KEY,
  addTime,
  createTimer,
  formatClock,
  formatDuration,
  formatDurationRange,
  isDone,
  isPaused,
  isRinging,
  loadTimers,
  pauseTimer,
  remainingMs,
  replaceTimer,
  resumeTimer,
  saveTimers,
  type Timer,
  type TimerStorage,
} from '@utils/timers';

function memoryStorage(initial: Record<string, string> = {}): TimerStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

const T0 = 1_700_000_000_000;

function running(seconds = 600, now = T0): Timer {
  return createTimer({ seconds, label: 'Bake' }, now, 'a');
}

describe('createTimer', () => {
  it('starts running, ending the given seconds from now', () => {
    const timer = createTimer({ seconds: 90, label: 'Simmer' }, T0, 'id-1');
    expect(timer).toEqual({ id: 'id-1', label: 'Simmer', duration: 90, endsAt: T0 + 90_000, pausedRemaining: null });
  });

  it('keeps the source recipe when given', () => {
    const source = { title: 'Chili', path: '/chili' };
    expect(createTimer({ seconds: 60, label: 'x', source }, T0, 'i').source).toEqual(source);
  });

  it('makes a unique id by default', () => {
    const a = createTimer({ seconds: 60, label: 'x' }, T0);
    const b = createTimer({ seconds: 60, label: 'x' }, T0);
    expect(a.id).not.toBe(b.id);
  });

  it('clamps to zero and to the maximum', () => {
    expect(createTimer({ seconds: -5, label: 'x' }, T0, 'i').duration).toBe(0);
    expect(createTimer({ seconds: MAX_TIMER_SECONDS + 99, label: 'x' }, T0, 'i').duration).toBe(MAX_TIMER_SECONDS);
  });
});

describe('remaining time and state', () => {
  it('counts down from the end time', () => {
    const timer = running(600);
    expect(remainingMs(timer, T0)).toBe(600_000);
    expect(remainingMs(timer, T0 + 250_000)).toBe(350_000);
  });

  it('goes negative once done, and is done exactly at its end', () => {
    const timer = running(60);
    expect(isDone(timer, T0 + 59_999)).toBe(false);
    expect(isDone(timer, T0 + 60_000)).toBe(true);
    expect(remainingMs(timer, T0 + 65_000)).toBe(-5_000);
  });

  it('rings only for a while after finishing', () => {
    const timer = running(60);
    expect(isRinging(timer, T0 + 59_000)).toBe(false);
    expect(isRinging(timer, T0 + 60_000)).toBe(true);
    expect(isRinging(timer, T0 + 60_000 + RING_DURATION_MS - 1)).toBe(true);
    expect(isRinging(timer, T0 + 60_000 + RING_DURATION_MS)).toBe(false);
    // Still done (shown as done), just quiet.
    expect(isDone(timer, T0 + 60_000 + RING_DURATION_MS)).toBe(true);
  });
});

describe('pause and resume', () => {
  it('stores the time left, which stays put while paused', () => {
    const paused = pauseTimer(running(600), T0 + 100_000);
    expect(isPaused(paused)).toBe(true);
    expect(paused.endsAt).toBeNull();
    expect(paused.pausedRemaining).toBe(500_000);
    expect(remainingMs(paused, T0 + 9_999_999)).toBe(500_000);
    expect(isDone(paused, T0 + 9_999_999)).toBe(false);
  });

  it('resumes with the time it had left', () => {
    const paused = pauseTimer(running(600), T0 + 100_000);
    const resumed = resumeTimer(paused, T0 + 1_000_000);
    expect(resumed.endsAt).toBe(T0 + 1_500_000);
    expect(resumed.pausedRemaining).toBeNull();
    expect(remainingMs(resumed, T0 + 1_000_000)).toBe(500_000);
  });

  it("leaves a paused timer alone when paused again, and a running one when resumed", () => {
    const paused = pauseTimer(running(), T0);
    expect(pauseTimer(paused, T0 + 5)).toBe(paused);
    const timer = running();
    expect(resumeTimer(timer, T0)).toBe(timer);
  });

  it("doesn't pause a done timer", () => {
    const timer = running(60);
    expect(pauseTimer(timer, T0 + 61_000)).toBe(timer);
  });
});

describe('addTime', () => {
  it('extends a running timer', () => {
    expect(addTime(running(600), 60, T0 + 100_000).endsAt).toBe(T0 + 660_000);
  });

  it('extends a paused timer', () => {
    const paused = pauseTimer(running(600), T0 + 100_000);
    expect(addTime(paused, 60, T0 + 200_000).pausedRemaining).toBe(560_000);
  });

  it('restarts a done timer with only the added time', () => {
    const timer = addTime(running(60), 60, T0 + 90_000);
    expect(timer.endsAt).toBe(T0 + 150_000);
    expect(isDone(timer, T0 + 90_000)).toBe(false);
  });

  it('caps the time left at the maximum', () => {
    const timer = addTime(running(MAX_TIMER_SECONDS), 60, T0);
    expect(remainingMs(timer, T0)).toBe(MAX_TIMER_SECONDS * 1000);
  });
});

describe('replaceTimer', () => {
  it('swaps in the timer with the same id, keeping order', () => {
    const a = createTimer({ seconds: 1, label: 'a' }, T0, 'a');
    const b = createTimer({ seconds: 1, label: 'b' }, T0, 'b');
    const b2 = { ...b, label: 'B' };
    expect(replaceTimer([a, b], b2)).toEqual([a, b2]);
  });
});

describe('loadTimers / saveTimers', () => {
  it('round-trips', () => {
    const storage = memoryStorage();
    const timers = [running(), pauseTimer(createTimer({ seconds: 5, label: 'x' }, T0, 'b'), T0)];
    expect(saveTimers(timers, storage)).toBe(true);
    expect(loadTimers(storage)).toEqual(timers);
  });

  it('removes the key when there are no timers', () => {
    const storage = memoryStorage({ [TIMERS_KEY]: '[]' });
    saveTimers([], storage);
    expect(storage.data).toEqual({});
  });

  it('reads missing, malformed, or non-array storage as none', () => {
    expect(loadTimers(memoryStorage())).toEqual([]);
    expect(loadTimers(memoryStorage({ [TIMERS_KEY]: '{not json' }))).toEqual([]);
    expect(loadTimers(memoryStorage({ [TIMERS_KEY]: '{"a":1}' }))).toEqual([]);
    expect(loadTimers(undefined)).toEqual([]);
  });

  it('drops malformed entries and keeps good ones', () => {
    const good = running();
    const storage = memoryStorage({
      [TIMERS_KEY]: JSON.stringify([
        good,
        null,
        { id: 'x' },
        { ...good, id: 'both', pausedRemaining: 5 },
        { ...good, id: 'neither', endsAt: null },
      ]),
    });
    expect(loadTimers(storage)).toEqual([good]);
  });

  it('survives storage that throws', () => {
    const throwing: TimerStorage = {
      getItem: vi.fn(() => {
        throw new Error('denied');
      }),
      setItem: vi.fn(() => {
        throw new Error('quota');
      }),
      removeItem: vi.fn(),
    };
    expect(loadTimers(throwing)).toEqual([]);
    expect(saveTimers([running()], throwing)).toBe(false);
    expect(saveTimers([running()], undefined)).toBe(false);
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [-5_000, '0:00'],
    [1, '0:01'],
    [999, '0:01'],
    [1_000, '0:01'],
    [1_001, '0:02'],
    [59_000, '0:59'],
    [60_000, '1:00'],
    [245_000, '4:05'],
    [720_000, '12:00'],
    [3_599_000, '59:59'],
    [3_600_000, '1:00:00'],
    [3_723_000, '1:02:03'],
    [86_400_000, '24:00:00'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0 seconds'],
    [1, '1 second'],
    [45, '45 seconds'],
    [60, '1 minute'],
    [90, '1 minute 30 seconds'],
    [1800, '30 minutes'],
    [3600, '1 hour'],
    [4500, '1 hour 15 minutes'],
    [7201, '2 hours 1 second'],
  ])('%i → %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});

describe('formatDurationRange', () => {
  it.each([
    [600, 600, '10 minutes'],
    [1800, 2400, '30–40 minutes'],
    [14400, 21600, '4–6 hours'],
    [30, 60, '30–60 seconds'],
    [1800, 3600, '30–60 minutes'],
    [3600, 5400, '60–90 minutes'],
    [60, 120, '1–2 minutes'],
    [90, 150, '90–150 seconds'],
    [3600, 4500, '60–75 minutes'],
    [45, 3600, '45 seconds – 1 hour'],
    [60, 14400, '1 minute – 4 hours'],
  ])('%i–%i → %s', (min, max, text) => {
    expect(formatDurationRange(min, max)).toBe(text);
  });
});
