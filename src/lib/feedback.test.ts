import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@apps-in-toss/web-framework', () => ({
  generateHapticFeedback: vi.fn(() => Promise.resolve()),
}));

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static nextState = 'running';

  state = FakeAudioContext.nextState;
  currentTime = 1;
  destination = {};
  starts = 0;
  gains: number[] = [];

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  resume = vi.fn(() => Promise.resolve().then(() => { this.state = 'running'; }));
  decodeAudioData = vi.fn(() => Promise.resolve({}));

  createBufferSource = vi.fn(() => ({
    buffer: null,
    loop: false,
    connect: vi.fn(),
    start: vi.fn(() => { this.starts += 1; }),
    stop: vi.fn(),
  }));

  createGain = vi.fn(() => ({
    gain: {
      setValueAtTime: vi.fn((value: number) => { this.gains.push(value); }),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));

  createOscillator = vi.fn(() => ({
    connect: vi.fn(),
    frequency: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    start: vi.fn(),
    stop: vi.fn(),
    type: 'sine',
  }));
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  vi.resetModules();
  FakeAudioContext.instances = [];
  FakeAudioContext.nextState = 'running';
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: true,
    headers: { get: () => 'audio/mpeg' },
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  })));
  vi.spyOn(performance, 'now').mockReturnValue(1000);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('feedback file playback', () => {
  it('keeps celebration music silent when background music is disabled', async () => {
    const { startCelebrationBgm, bgmPrefs, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    bgmPrefs.enabled = false;
    const restore = startCelebrationBgm();
    restore();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(FakeAudioContext.instances).toHaveLength(0);
    __resetFeedbackForTest();
  });

  it('replaces study music with a loop and restores it on close', async () => {
    const { startBgm, startCelebrationBgm, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    startBgm();
    const audio = FakeAudioContext.instances[0];
    const restore = startCelebrationBgm();
    expect(audio.createOscillator.mock.results.every(result => result.value.stop.mock.calls.length === 2)).toBe(true);
    await flush();
    await flush();
    const source = audio.createBufferSource.mock.results[0].value;
    expect(source.loop).toBe(true);
    expect(source.start).toHaveBeenCalledOnce();
    expect(audio.gains).toContain(0.2);
    expect(globalThis.fetch).toHaveBeenCalledWith('/celebration/celebration-bgm.mp3');
    restore();
    expect(source.stop).toHaveBeenCalledOnce();
    expect(audio.createOscillator).toHaveBeenCalledTimes(6);
    __resetFeedbackForTest();
  });

  it('does not play a late download after the celebration closes', async () => {
    let resolve!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(done => { resolve = done; }));
    const { startCelebrationBgm, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    const restore = startCelebrationBgm();
    restore();
    resolve(new Response(new ArrayBuffer(8)));
    await flush();
    await flush();
    expect(FakeAudioContext.instances[0].createBufferSource).not.toHaveBeenCalled();
    __resetFeedbackForTest();
  });

  it('pauses in the background and resumes the same celebration without another download', async () => {
    const { startCelebrationBgm, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    const restore = startCelebrationBgm();
    await flush();
    await flush();
    const audio = FakeAudioContext.instances[0];
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audio.createBufferSource.mock.results[0].value.stop).toHaveBeenCalledOnce();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(audio.createBufferSource).toHaveBeenCalledTimes(2);
    expect(globalThis.fetch).toHaveBeenCalledOnce();
    restore();
    __resetFeedbackForTest();
  });

  it('stops an active celebration when music is switched off', async () => {
    const { startCelebrationBgm, setBgmEnabled, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    const restore = startCelebrationBgm();
    await flush();
    await flush();
    const audio = FakeAudioContext.instances[0];
    const source = audio.createBufferSource.mock.results[0].value;
    setBgmEnabled(false);
    expect(source.stop).toHaveBeenCalledOnce();
    restore();
    expect(audio.createOscillator).not.toHaveBeenCalled();
    __resetFeedbackForTest();
  });

  it('preloads and plays file sfx through a gain node', async () => {
    const { feedbackCorrect, preloadSfx, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();

    preloadSfx();
    await flush();
    await flush();
    feedbackCorrect(false, false, 1);

    const audio = FakeAudioContext.instances[0];
    expect(audio.starts).toBe(1);
    expect(audio.gains).toContain(0.42);
    expect((globalThis.fetch as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('/sfx/correct.mp3');
  });

  it('limits rapid repeated plays of the same file sfx', async () => {
    const { feedbackCorrect, preloadSfx, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();

    preloadSfx();
    await flush();
    await flush();
    feedbackCorrect(false, false, 1);
    vi.mocked(performance.now).mockReturnValue(1050);
    feedbackCorrect(false, false, 1);
    vi.mocked(performance.now).mockReturnValue(1130);
    feedbackCorrect(false, false, 1);

    expect(FakeAudioContext.instances[0].starts).toBe(2);
  });

  it('does not load or play files when sound is disabled', async () => {
    const { feedbackWrong, preloadSfx, soundPrefs, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    soundPrefs.enabled = false;

    preloadSfx();
    feedbackWrong();

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it('starts generated background music after audio is available', async () => {
    const { startBgm, setBgmEnabled, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();

    startBgm();

    const audio = FakeAudioContext.instances[0];
    expect(audio.createOscillator).toHaveBeenCalledTimes(3);
    expect(audio.gains).toContain(0.055);

    setBgmEnabled(false);
  });

  it('starts background music after a suspended audio context resumes', async () => {
    FakeAudioContext.nextState = 'suspended';
    const { startBgm, setBgmEnabled, __resetFeedbackForTest } = await import('./feedback');
    __resetFeedbackForTest();
    FakeAudioContext.nextState = 'suspended';

    startBgm();
    const audio = FakeAudioContext.instances[0];

    expect(audio.resume).toHaveBeenCalled();
    expect(audio.createOscillator).not.toHaveBeenCalled();

    await flush();
    await flush();

    expect(audio.createOscillator).toHaveBeenCalledTimes(3);
    expect(audio.gains).toContain(0.055);

    setBgmEnabled(false);
  });
});
