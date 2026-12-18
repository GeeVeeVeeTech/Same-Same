import { SignSpeakError, type RecognitionResult, type SignSpeakErrorCode, type SignSpeakService } from './signSpeak';

export interface MockSignSpeakOptions {
  /** Text to "recognize" for the next call. Defaults to a fixed word. */
  nextText?: () => string;
  /** Confidence for each call. Defaults to high, with every 4th call low. */
  nextConfidence?: (callNumber: number) => number | undefined;
  /** Simulated latency. */
  delayMs?: number;
  /** When set, every call rejects with this error code. */
  failWith?: SignSpeakErrorCode;
}

/** Stand-in for Sign-Speak. No network, no key, ignores the video. */
export function createMockSignSpeak(options: MockSignSpeakOptions = {}): SignSpeakService {
  const {
    nextText = () => 'banana',
    nextConfidence = (n) => (n % 4 === 0 ? 0.35 : 0.92),
    delayMs = 900,
    failWith,
  } = options;
  let calls = 0;

  return {
    kind: 'mock',
    recognize(_video, { signal, onStatus } = {}) {
      calls += 1;
      onStatus?.('sending');
      const midway = setTimeout(() => onStatus?.('recognizing'), delayMs / 3);
      const callNumber = calls;
      return new Promise<RecognitionResult>((resolve, reject) => {
        const aborted = () => reject(new SignSpeakError('aborted', 'Recognition was cancelled.'));
        if (signal?.aborted) return aborted();
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          onStatus?.('received');
          if (failWith) return reject(new SignSpeakError(failWith, `Mock failure: ${failWith}`));
          resolve({ text: nextText(), confidence: nextConfidence(callNumber) });
        }, delayMs);
        const onAbort = () => {
          clearTimeout(timer);
          clearTimeout(midway);
          aborted();
        };
        signal?.addEventListener('abort', onAbort);
      });
    },
  };
}

/** A few answers per letter so mock results fit the round. */
export const MOCK_WORDS: Record<string, string[]> = {
  A: ['apple', 'ant', 'airplane'], B: ['banana', 'bear', 'boat'], C: ['cat', 'cookie', 'chair'],
  D: ['dog', 'drum', 'desk'], E: ['egg', 'eagle', 'elbow'], F: ['fish', 'fork', 'flower'],
  G: ['goat', 'grape', 'guitar'], H: ['hat', 'horse', 'house'], I: ['ice', 'igloo', 'ink'],
  J: ['jam', 'jacket', 'juice'], K: ['kite', 'key', 'kiwi'], L: ['lamp', 'lion', 'lemon'],
  M: ['milk', 'moon', 'map'], N: ['nest', 'nurse', 'noodle'], O: ['orange', 'owl', 'oven'],
  P: ['pizza', 'pen', 'pig'], Q: ['quilt', 'queen', 'quarter'], R: ['rain', 'ring', 'rabbit'],
  S: ['sun', 'sock', 'soup'], T: ['tree', 'train', 'table'], U: ['umbrella', 'uncle', 'uniform'],
  V: ['van', 'vase', 'violin'], W: ['water', 'whale', 'window'], X: ['xylophone', 'x-ray'],
  Y: ['yarn', 'yogurt', 'yak'], Z: ['zebra', 'zipper', 'zoo'],
};

export function mockWordFor(letter: string, pick: () => number = Math.random): string {
  const words = MOCK_WORDS[letter.toUpperCase()] ?? ['hello'];
  return words[Math.min(words.length - 1, Math.floor(pick() * words.length))];
}
