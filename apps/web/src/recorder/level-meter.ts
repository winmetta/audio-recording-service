/**
 * What the meter needs from the browser, injectable so tests can fake it.
 * Only the parts used here: an audio context that can make a source from a
 * stream and an analyser.
 */
export type AudioContextLike = new () => {
  state: string;
  createMediaStreamSource(stream: MediaStream): {
    connect(node: unknown): void;
  };
  createAnalyser(): {
    fftSize: number;
    getByteTimeDomainData(data: Uint8Array<ArrayBuffer>): void;
  };
  resume(): Promise<void>;
  close(): Promise<void>;
};

export interface LevelMeter {
  /** The current loudness from 0 (silence) to 1 (full scale). */
  read(): number;
  /** Wakes the audio context if the browser started it suspended. */
  resume(): void;
  dispose(): void;
}

/** Quietest level shown: anything below this reads as 0. */
export const FLOOR_DB = -60;

/** Loudness of one block of samples (bytes centred on 128) from 0 to 1. */
export function levelOf(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const byte of samples) {
    const v = (byte - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / samples.length);
  if (rms === 0) return 0;
  const db = 20 * Math.log10(rms);
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
}

/**
 * A live loudness reading of the microphone stream. It listens through its own
 * analyser and connects nothing onward: the analyser is a dead end, so it is
 * never in the path that is recorded or played. Returns null when the browser
 * cannot make one, and the recording carries on without a meter.
 */
export function createLevelMeter(
  stream: MediaStream,
  AudioContext: AudioContextLike | undefined,
): LevelMeter | null {
  if (!AudioContext) return null;
  try {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    return {
      read() {
        try {
          analyser.getByteTimeDomainData(samples);
          return levelOf(samples);
        } catch {
          return 0;
        }
      },
      resume() {
        if (context.state === "suspended")
          void context.resume().catch(() => {});
      },
      dispose() {
        void context.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}
