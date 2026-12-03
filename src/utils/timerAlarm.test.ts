import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ALARM_REPEAT_MS, BEEP_OFFSETS, createAlarm } from '@utils/timerAlarm';
import { ALARM_VIBRATION_PATTERN } from '@utils/haptics';

/** Just enough of an AudioContext to count the beeps scheduled. */
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = 'suspended';
  currentTime = 10;
  destination = {};
  started: number[] = [];
  // Settles later, as in browsers.
  resume = vi.fn(() =>
    Promise.resolve().then(() => {
      this.state = 'running';
    }),
  );
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createOscillator() {
    const context = this;
    return {
      type: 'sine',
      frequency: { value: 0 },
      connect: (node: unknown) => node,
      start(at: number) {
        context.started.push(at);
      },
      stop: vi.fn(),
    };
  }
  createGain() {
    const param = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
    return { gain: param, connect: (node: unknown) => node };
  }
}

function environment(overrides: Record<string, unknown> = {}) {
  return {
    AudioContext: FakeAudioContext as unknown as new () => AudioContext,
    navigator: { vibrate: vi.fn(() => true) },
    setInterval: (handler: () => void, ms: number) => setInterval(handler, ms) as unknown as number,
    clearInterval: (id: number) => clearInterval(id),
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudioContext.instances = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createAlarm', () => {
  it('creates no audio context until unlocked', () => {
    const alarm = createAlarm(environment());
    alarm.start();
    expect(FakeAudioContext.instances).toHaveLength(0);
    alarm.stop();
  });

  it('creates and resumes one audio context on unlock', async () => {
    const alarm = createAlarm(environment());
    alarm.unlock();
    alarm.unlock();
    expect(FakeAudioContext.instances).toHaveLength(1);
    await vi.runAllTimersAsync();
    expect(FakeAudioContext.instances[0].state).toBe('running');
  });

  it('beeps a short run on start, and again on repeat', async () => {
    const alarm = createAlarm(environment());
    alarm.unlock();
    await vi.runAllTimersAsync();
    const context = FakeAudioContext.instances[0];
    alarm.start();
    expect(alarm.ringing).toBe(true);
    expect(context.started).toEqual(BEEP_OFFSETS.map((offset) => 10 + offset));
    vi.advanceTimersByTime(ALARM_REPEAT_MS * 2);
    expect(context.started).toHaveLength(BEEP_OFFSETS.length * 3);
  });

  it('vibrates each time it rings, and stops vibrating when stopped', () => {
    const env = environment();
    const alarm = createAlarm(env);
    alarm.start();
    vi.advanceTimersByTime(ALARM_REPEAT_MS);
    expect(env.navigator.vibrate).toHaveBeenCalledTimes(2);
    expect(env.navigator.vibrate).toHaveBeenCalledWith(ALARM_VIBRATION_PATTERN);
    alarm.stop();
    expect(env.navigator.vibrate).toHaveBeenLastCalledWith(0);
  });

  it('stays silent but still vibrates while the context is suspended', () => {
    const env = environment();
    const alarm = createAlarm(env);
    alarm.unlock(); // resume() hasn't settled yet
    alarm.start();
    expect(FakeAudioContext.instances[0].started).toEqual([]);
    expect(env.navigator.vibrate).toHaveBeenCalled();
    alarm.stop();
  });

  it('stops repeating when stopped', async () => {
    const alarm = createAlarm(environment());
    alarm.unlock();
    await vi.runAllTimersAsync();
    alarm.start();
    alarm.stop();
    expect(alarm.ringing).toBe(false);
    vi.advanceTimersByTime(ALARM_REPEAT_MS * 5);
    expect(FakeAudioContext.instances[0].started).toHaveLength(BEEP_OFFSETS.length);
  });

  it('ignores a second start, and a stop when not ringing', () => {
    const env = environment();
    const alarm = createAlarm(env);
    alarm.stop();
    expect(env.navigator.vibrate).not.toHaveBeenCalled();
    alarm.start();
    alarm.start();
    expect(env.navigator.vibrate).toHaveBeenCalledTimes(1);
    alarm.stop();
  });

  it('falls back to webkitAudioContext', () => {
    const alarm = createAlarm(environment({ AudioContext: undefined, webkitAudioContext: FakeAudioContext }));
    alarm.unlock();
    expect(FakeAudioContext.instances).toHaveLength(1);
  });

  it('works without Web Audio or vibration', () => {
    const alarm = createAlarm(environment({ AudioContext: undefined, navigator: undefined }));
    alarm.unlock();
    alarm.start();
    expect(alarm.ringing).toBe(true);
    alarm.stop();
    expect(alarm.ringing).toBe(false);
  });

  it('survives an audio context that throws', () => {
    const Broken = function () {
      throw new Error('no audio');
    } as unknown as new () => AudioContext;
    const alarm = createAlarm(environment({ AudioContext: Broken }));
    expect(() => alarm.unlock()).not.toThrow();
    expect(() => alarm.start()).not.toThrow();
    alarm.stop();
  });
});
