import fs from 'fs';
import path from 'path';

import { isLowConfidence } from '@/services/signSpeak';

import {
  ALERT_AT_SECONDS,
  MASCOT_LABELS,
  MASCOT_STATES,
  mascotForPlay,
  mascotForRecognition,
  mascotForScore,
  reactionForAnswer,
} from '../mascotState';

const play = (over: Partial<Parameters<typeof mascotForPlay>[0]> = {}) =>
  mascotForPlay({ recognizing: false, reaction: null, remainingSeconds: 120, ...over });

describe('mascot during play', () => {
  it('is idle by default', () => {
    expect(play()).toBe('idle');
  });

  it('thinks while ASL recognition runs, above everything else', () => {
    expect(play({ recognizing: true })).toBe('thinking');
    expect(play({ recognizing: true, reaction: 'success', remainingSeconds: 5 })).toBe('thinking');
  });

  it('shows a success or retry reaction until it is cleared', () => {
    expect(play({ reaction: 'success' })).toBe('success');
    expect(play({ reaction: 'retry' })).toBe('retry');
    expect(play({ reaction: 'retry', remainingSeconds: 10 })).toBe('retry');
  });

  it('goes on alert from 30 seconds left, and not once time is up', () => {
    expect(ALERT_AT_SECONDS).toBe(30);
    expect(play({ remainingSeconds: 31 })).toBe('idle');
    expect(play({ remainingSeconds: 30 })).toBe('alert');
    expect(play({ remainingSeconds: 1 })).toBe('alert');
    expect(play({ remainingSeconds: 0 })).toBe('idle');
  });
});

describe('mascot reactions', () => {
  it('reacts to a committed answer', () => {
    expect(reactionForAnswer('valid')).toBe('success');
    expect(reactionForAnswer('wrong-letter')).toBe('retry');
    expect(reactionForAnswer('empty')).toBeNull();
  });

  it('reacts to recognition: retry on low confidence or failure', () => {
    expect(mascotForRecognition({ kind: 'recognized', lowConfidence: false })).toBe('success');
    expect(mascotForRecognition({ kind: 'recognized', lowConfidence: true })).toBe('retry');
    expect(mascotForRecognition({ kind: 'failed' })).toBe('retry');
  });

  it('agrees with the service confidence threshold', () => {
    const outcome = (confidence?: number) =>
      mascotForRecognition({ kind: 'recognized', lowConfidence: isLowConfidence({ text: 'bear', confidence }) });
    expect(outcome(0.9)).toBe('success');
    expect(outcome(0.3)).toBe('retry');
    expect(outcome(undefined)).toBe('success');
  });

  it('celebrates a score of half or better', () => {
    expect(mascotForScore(6, 12)).toBe('success');
    expect(mascotForScore(12, 12)).toBe('success');
    expect(mascotForScore(5, 12)).toBe('retry');
    expect(mascotForScore(0, 12)).toBe('retry');
    expect(mascotForScore(0, 0)).toBe('retry');
  });
});

describe('mascot art', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'mascotImages.ts'), 'utf8');
  const assets = path.join(__dirname, '..', '..', '..', '..', 'assets', 'marley');

  it('labels every state for screen readers', () => {
    for (const state of MASCOT_STATES) expect(MASCOT_LABELS[state]).toMatch(/^Marley /);
    expect(MASCOT_LABELS.thinking).toBe('Marley is thinking');
  });

  it('maps every state to an image file that exists, or to the fallback portrait', () => {
    expect(fs.existsSync(path.join(assets, 'marley.png'))).toBe(true);
    for (const state of MASCOT_STATES) {
      const own = manifest.includes(`${state}: require('../../../assets/marley/${state}.png')`);
      const fallback = manifest.includes(`${state}: MASCOT_FALLBACK_IMAGE`);
      expect(own || fallback).toBe(true);
      if (own) expect(fs.existsSync(path.join(assets, `${state}.png`))).toBe(true);
    }
  });
});
