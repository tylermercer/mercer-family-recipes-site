import { alarmHaptic, stopHaptic } from '@utils/haptics';

/**
 * The sound (and buzz) of a finished cooking timer: a short run of beeps, repeated until stopped.
 * The beeps are generated with Web Audio, so there's no audio file to download or cache.
 *
 * Browsers only let a page make sound after the user has interacted with it, so the audio context
 * is created (or resumed) by unlock(), which the page calls from a click, such as the one that
 * opens the timer dialog. Until then start() still vibrates, but stays silent.
 */

type AudioContextConstructor = new () => AudioContext;

interface AlarmEnvironment {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
  navigator?: { vibrate?: (pattern: number | number[]) => boolean };
  setInterval: (handler: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
}

export interface Alarm {
  /** Creates or resumes the audio context. Call it from a user gesture. */
  unlock(): void;
  /** Starts beeping (and buzzing) on repeat. Does nothing if already ringing. */
  start(): void;
  /** Stops beeping and any vibration. */
  stop(): void;
  readonly ringing: boolean;
}

/** How often the beep pattern repeats. */
export const ALARM_REPEAT_MS = 1200;
/** Start offsets (seconds) of the beeps in each repeat. */
export const BEEP_OFFSETS = [0, 0.18, 0.36];
const BEEP_SECONDS = 0.12;
const BEEP_HZ = 1760;
const BEEP_GAIN = 0.18;

function beep(context: AudioContext, at: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'square';
  oscillator.frequency.value = BEEP_HZ;
  // A quick fade in and out, so the beep doesn't click.
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(BEEP_GAIN, at + 0.01);
  gain.gain.setValueAtTime(BEEP_GAIN, at + BEEP_SECONDS - 0.02);
  gain.gain.linearRampToValueAtTime(0, at + BEEP_SECONDS);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + BEEP_SECONDS);
}

export function createAlarm(env: AlarmEnvironment = window as unknown as AlarmEnvironment): Alarm {
  let context: AudioContext | null = null;
  let interval: number | null = null;

  function unlock() {
    try {
      if (!context) {
        const Context = env.AudioContext ?? env.webkitAudioContext;
        if (!Context) return;
        context = new Context();
      }
      if (context.state === 'suspended') void context.resume().catch(() => {});
    } catch {
      context = null;
    }
  }

  function ring() {
    alarmHaptic(env.navigator);
    if (!context || context.state !== 'running') return;
    try {
      const now = context.currentTime;
      for (const offset of BEEP_OFFSETS) beep(context, now + offset);
    } catch {
      // A closed or broken context: stay silent rather than throw from a timer.
    }
  }

  return {
    unlock,
    start() {
      if (interval !== null) return;
      ring();
      interval = env.setInterval(ring, ALARM_REPEAT_MS);
    },
    stop() {
      if (interval === null) return;
      env.clearInterval(interval);
      interval = null;
      stopHaptic(env.navigator);
    },
    get ringing() {
      return interval !== null;
    },
  };
}
