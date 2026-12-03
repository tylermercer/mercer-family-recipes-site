/**
 * Cooking timers, kept per browser in localStorage so they survive reloads and moving between
 * pages. A running timer stores when it ends, not a ticking count: the time left is always worked
 * out from Date.now(), so a throttled background tab or a reload can't make it drift. A paused
 * timer stores the time it had left instead.
 *
 * Functions here are pure (they take `now` and return new timers); the page code in
 * CookingTimers.astro saves and renders them.
 */

export type TimerStorage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Timer {
  id: string;
  label: string;
  /** The length it was set to, in seconds. */
  duration: number;
  /** When it ends (ms since the epoch) while running; null while paused. */
  endsAt: number | null;
  /** Milliseconds left while paused; null while running. */
  pausedRemaining: number | null;
  /** The recipe it came from, so the bar on another page can link back to it. */
  source?: { title: string; path: string };
}

export const TIMERS_KEY = 'cooking-timers';
/** The longest timer the setup dialog accepts, and the most "+1 min" can stretch one to. */
export const MAX_TIMER_SECONDS = 24 * 60 * 60;
/** A finished timer beeps for this long, then stays on screen as done, silently, until dismissed. */
export const RING_DURATION_MS = 2 * 60 * 1000;

function isTimer(value: unknown): value is Timer {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  const running = typeof t.endsAt === 'number' && t.pausedRemaining === null;
  const paused = t.endsAt === null && typeof t.pausedRemaining === 'number';
  return (
    typeof t.id === 'string' &&
    typeof t.label === 'string' &&
    typeof t.duration === 'number' &&
    (running || paused)
  );
}

/** The saved timers, oldest first. Missing, unreadable, or malformed storage reads as none. */
export function loadTimers(storage: TimerStorage | undefined = globalThis.localStorage): Timer[] {
  try {
    const raw = storage?.getItem(TIMERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isTimer) : [];
  } catch {
    return [];
  }
}

/** Saves the timers (removing the key when there are none). Returns false if storage failed. */
export function saveTimers(timers: readonly Timer[], storage: TimerStorage | undefined = globalThis.localStorage): boolean {
  try {
    if (!storage) return false;
    if (timers.length === 0) storage.removeItem(TIMERS_KEY);
    else storage.setItem(TIMERS_KEY, JSON.stringify(timers));
    return true;
  } catch {
    return false;
  }
}

function newId(now: number): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${now.toString(36)}-${random}`;
}

/** A new running timer. */
export function createTimer(
  options: { seconds: number; label: string; source?: Timer['source'] },
  now: number,
  id: string = newId(now),
): Timer {
  const seconds = Math.min(Math.max(0, options.seconds), MAX_TIMER_SECONDS);
  return {
    id,
    label: options.label,
    duration: seconds,
    endsAt: now + seconds * 1000,
    pausedRemaining: null,
    ...(options.source ? { source: options.source } : {}),
  };
}

/** Milliseconds left: negative once it's past its end (by how long it's been done). */
export function remainingMs(timer: Timer, now: number): number {
  return timer.endsAt === null ? (timer.pausedRemaining ?? 0) : timer.endsAt - now;
}

export function isPaused(timer: Timer): boolean {
  return timer.endsAt === null;
}

/** Whether it has run out. A paused timer never has. */
export function isDone(timer: Timer, now: number): boolean {
  return !isPaused(timer) && remainingMs(timer, now) <= 0;
}

/** Whether it should be beeping: done, and for less than RING_DURATION_MS. */
export function isRinging(timer: Timer, now: number): boolean {
  return isDone(timer, now) && now - timer.endsAt! < RING_DURATION_MS;
}

/** Stops the clock, keeping the time left. Done timers can't be paused. */
export function pauseTimer(timer: Timer, now: number): Timer {
  if (isPaused(timer) || isDone(timer, now)) return timer;
  return { ...timer, endsAt: null, pausedRemaining: remainingMs(timer, now) };
}

/** Starts the clock again with the time it had left. */
export function resumeTimer(timer: Timer, now: number): Timer {
  if (!isPaused(timer)) return timer;
  return { ...timer, endsAt: now + (timer.pausedRemaining ?? 0), pausedRemaining: null };
}

/**
 * Adds time. A done timer starts over with just the added time, like a snooze, so "+1 min" on a
 * finished timer means "one more minute". Never goes past MAX_TIMER_SECONDS left.
 */
export function addTime(timer: Timer, seconds: number, now: number): Timer {
  const cap = MAX_TIMER_SECONDS * 1000;
  const left = isDone(timer, now) ? 0 : remainingMs(timer, now);
  const next = Math.min(left + seconds * 1000, cap);
  return isPaused(timer)
    ? { ...timer, pausedRemaining: next }
    : { ...timer, endsAt: now + next };
}

/** Replaces the timer with the same id. */
export function replaceTimer(timers: readonly Timer[], timer: Timer): Timer[] {
  return timers.map((t) => (t.id === timer.id ? timer : t));
}

/**
 * A countdown clock: "4:05", "12:00", "1:02:03". Rounds up, so it shows "0:01" until the last
 * second is over, and reaches "0:00" exactly when the timer is done. Negative reads as zero.
 */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** A length in words: "30 minutes", "1 hour 15 minutes", "1 minute 30 seconds". */
export function formatDuration(totalSeconds: number): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts = [];
  if (hours) parts.push(plural(hours, 'hour'));
  if (minutes) parts.push(plural(minutes, 'minute'));
  if (seconds || parts.length === 0) parts.push(plural(seconds, 'second'));
  return parts.join(' ');
}

/**
 * A range in words with an en dash: "30–40 minutes", "60–90 minutes". When no one unit fits both
 * ends in whole, modest numbers, each end gets its own words: "45 seconds – 1 hour".
 */
export function formatDurationRange(min: number, max: number): string {
  if (min === max) return formatDuration(min);
  for (const [size, unit] of [
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ] as const) {
    if (min % size === 0 && max % size === 0 && min >= size && max / size <= 180) {
      return `${min / size}–${plural(max / size, unit)}`;
    }
  }
  return `${formatDuration(min)} – ${formatDuration(max)}`;
}
