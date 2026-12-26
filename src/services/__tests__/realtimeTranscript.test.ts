import { cleanSignedAnswer } from '@/game';

import { RealtimeTranscript } from '../realtimeTranscript';

/**
 * Event shapes follow Sign-Speak's documented examples (docs read 2026-12-18).
 * TODO: add sequences captured from a device with the __DEV__ event log.
 */
describe('realtime transcript', () => {
  it('replaces interim text with each delta: text is the full text so far', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'item_1', text: 'Polar' });
    t.delta({ item_id: 'item_1', text: 'Polar bear' });
    expect(t.view()).toMatchObject({ finalText: '', interimText: 'Polar bear', text: 'Polar bear' });
    t.done({ item_id: 'item_1', text: 'Polar bear.', confidence: 0.65 });
    expect(t.view()).toMatchObject({ finalText: 'Polar bear.', interimText: '', text: 'Polar bear.' });
    expect(t.confidence).toBe(0.65);
  });

  it('shows the finals so far, then the current interim', () => {
    const t = new RealtimeTranscript();
    // The documented delta example.
    t.delta({
      item_id: 'item_f214',
      text: 'Yes, you can export your data analysis in various',
      segments: [
        { id: 'seg_8303', start: 0.0, end: 4.533, status: 'final', text: 'Yes, you can export' },
        { id: 'seg_4092', start: 4.533, end: 7.467, status: 'tentative', text: 'your data analysis in various' },
      ],
    });
    expect(t.view()).toMatchObject({
      finalText: 'Yes, you can export',
      interimText: 'your data analysis in various',
      text: 'Yes, you can export your data analysis in various',
    });
  });

  it('keeps every final segment, in order, when later events leave earlier ones out', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'i', text: 'Polar', segments: [{ id: 'a', start: 0, status: 'final', text: 'Polar' }] });
    // Only the newest phrase is sent.
    t.delta({ item_id: 'i', text: 'bear', segments: [{ id: 'b', start: 1.2, status: 'tentative', text: 'bea' }] });
    expect(t.view().text).toBe('Polar bea');
    t.delta({ item_id: 'i', text: 'bear', segments: [{ id: 'b', start: 1.2, status: 'final', text: 'bear' }] });
    expect(t.view()).toMatchObject({ finalText: 'Polar bear', interimText: '', text: 'Polar bear' });
    // The done event repeats only the last segment, under the same id.
    t.done({ item_id: 'i', text: 'bear', segments: [{ id: 'b', start: 1.2, text: 'bear' }] });
    expect(t.view().text).toBe('Polar bear');
    expect(cleanSignedAnswer(t.view().text, 'P')).toBe('polar bear');
  });

  it('drops a tentative segment that a later delta replaces', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'i', segments: [{ id: 'a', status: 'tentative', text: 'Pole' }] });
    t.delta({ item_id: 'i', segments: [{ id: 'b', status: 'finalizing', text: 'Polar' }] });
    expect(t.view()).toMatchObject({ finalText: '', interimText: 'Polar', text: 'Polar' });
  });

  it('takes the done event as the whole utterance when its segments are new', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'i', text: 'Hi how', segments: [{ id: 'x1', start: 0.5, status: 'final', text: 'Hi' }, { id: 'x2', start: 1, status: 'tentative', text: 'how' }] });
    // The documented done example: the final model's own segment, a new id.
    t.done({ item_id: 'i', text: 'Hi, how are you?', segments: [{ id: 'seg_0de2', start: 0.6, end: 2.4, text: 'Hi, how are you?' }], confidence: 0.65 });
    expect(t.view()).toMatchObject({ finalText: 'Hi, how are you?', interimText: '', text: 'Hi, how are you?' });
  });

  it('joins several utterances of one attempt in the order they appeared', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'one', text: 'Polar' });
    t.done({ item_id: 'one', text: 'Polar' });
    t.delta({ item_id: 'two', text: 'be' });
    expect(t.view()).toMatchObject({ finalText: 'Polar', interimText: 'be', text: 'Polar be' });
    t.delta({ item_id: 'one', text: 'Pole' }); // late delta for a finished utterance
    t.done({ item_id: 'two', text: 'bear' });
    expect(t.view().text).toBe('Polar bear');
  });

  it('joins fingerspelled letters that arrive as separate utterances', () => {
    const t = new RealtimeTranscript();
    for (const [i, letter] of ['C', 'A', 'R'].entries()) t.done({ item_id: `item_${i}`, text: letter });
    expect(t.view().text).toBe('C A R');
    expect(cleanSignedAnswer(t.view().text, 'C')).toBe('car');
  });

  it('copes with events that have no item_id or no text', () => {
    const t = new RealtimeTranscript();
    t.delta({});
    expect(t.view().text).toBe('');
    t.delta({ text: 'Bear' });
    t.done({ text: 'Bear' });
    expect(t.view()).toMatchObject({ finalText: 'Bear', interimText: '', text: 'Bear' });
  });
});

describe('done-only text (what gets scored)', () => {
  it('is empty while only deltas have arrived', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'a', text: 'Soap.' });
    expect(t.view().text).toBe('Soap.');
    expect(t.view().doneText).toBe('');
  });

  it('is the done text, not the interim text it replaces', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'a', text: 'Meat', segments: [{ id: 's1', text: 'Meat', status: 'final' }] });
    t.done({ item_id: 'a', text: 'Steak', confidence: 0.99, segments: [{ id: 's9', text: 'Steak' }] });
    expect(t.view().doneText).toBe('Steak');
  });

  it('leaves out an utterance that has no done event yet', () => {
    const t = new RealtimeTranscript();
    t.delta({ item_id: 'a', text: 'Polar' });
    t.done({ item_id: 'a', text: 'Polar' });
    t.delta({ item_id: 'b', text: 'bear', segments: [{ id: 's1', text: 'bear', status: 'final' }] });
    expect(t.view().text).toBe('Polar bear');
    expect(t.view().doneText).toBe('Polar');
    t.done({ item_id: 'b', text: 'bear' });
    expect(t.view().doneText).toBe('Polar bear');
  });
});
