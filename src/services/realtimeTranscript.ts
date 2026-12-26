/**
 * Builds the transcript of one signing attempt from Sign-Speak realtime events.
 *
 * From the docs (read 2026-12-18):
 *   - Deltas and the done event of one utterance share an `item_id`.
 *   - `text` is always the full text so far, never just the newest part.
 *   - Events may carry `segments` (phrases). In a delta each has a status:
 *     tentative (still being signed), finalizing (settling) or final (locked,
 *     will not change). The done event has the whole utterance, every segment final.
 *
 * The rules here, so that no recognized word is dropped:
 *   - Every item of the attempt is kept, in the order it first appeared. The
 *     transcript is all of them joined, not just the newest.
 *   - A final segment is never dropped. If a later event leaves one out, it stays.
 *   - Interim text is shown after the finals and is replaced, not appended, on each delta.
 *
 * Pure data, no timers and no I/O: see the tests for event sequences.
 */

export interface SegmentEvent {
  id?: string;
  start?: number;
  end?: number;
  /** Absent on the done event, where every segment is final. */
  status?: string;
  text?: string;
}

export interface TranscriptEvent {
  item_id?: string;
  text?: string;
  segments?: SegmentEvent[];
  confidence?: number | null;
}

export interface TranscriptView {
  /** Locked text: finished items, and final segments of the item being signed. */
  finalText: string;
  /** Text that may still change. */
  interimText: string;
  /** Everything, in order. A live preview: it includes text that may still change. */
  text: string;
  /** Text from done events only: the final model's read. This is what gets scored. */
  doneText: string;
}

interface Segment {
  id: string;
  text: string;
  final: boolean;
  start?: number;
}

interface Item {
  /** Phrases, when the events carry them. Null means only `text` is known. */
  segments: Segment[] | null;
  text: string;
  done: boolean;
}

export const EMPTY_TRANSCRIPT: TranscriptView = { finalText: '', interimText: '', text: '', doneText: '' };

const join = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' ');

function toSegments(list: SegmentEvent[], allFinal: boolean): Segment[] {
  return list.map((s, i) => ({
    id: typeof s.id === 'string' ? s.id : `#${i}`,
    text: typeof s.text === 'string' ? s.text : '',
    final: allFinal || s.status === 'final',
    start: typeof s.start === 'number' ? s.start : undefined,
  }));
}

/** `next`, plus any final segment of `previous` that `next` left out, in signing order. */
function keepFinals(previous: Segment[] | null, next: Segment[]): Segment[] {
  const ids = new Set(next.map((s) => s.id));
  const kept = (previous ?? []).filter((s) => s.final && !ids.has(s.id));
  if (kept.length === 0) return next;
  const all = [...kept, ...next];
  // Start times, when every segment has one, give the signing order. The sort is stable.
  return all.every((s) => s.start !== undefined) ? all.sort((a, b) => (a.start as number) - (b.start as number)) : all;
}

export class RealtimeTranscript {
  private readonly items = new Map<string, Item>();
  /** The relative score from the last done event, if any. */
  confidence: number | undefined;

  private item(id: string | undefined): Item {
    const key = id ?? '';
    let item = this.items.get(key);
    if (!item) {
      item = { segments: null, text: '', done: false };
      this.items.set(key, item);
    }
    return item;
  }

  /** slr.transcript.delta */
  delta(event: TranscriptEvent): void {
    const item = this.item(event.item_id);
    if (item.done) return; // A late delta for an utterance that already has its final text.
    if (typeof event.text === 'string') item.text = event.text;
    if (Array.isArray(event.segments) && event.segments.length > 0) {
      item.segments = keepFinals(item.segments, toSegments(event.segments, false));
    }
  }

  /** slr.transcript.done */
  done(event: TranscriptEvent): void {
    const item = this.item(event.item_id);
    item.done = true;
    if (typeof event.text === 'string') item.text = event.text;
    if (typeof event.confidence === 'number') this.confidence = event.confidence;
    if (Array.isArray(event.segments) && event.segments.length > 0) {
      const next = toSegments(event.segments, true);
      const known = new Set((item.segments ?? []).map((s) => s.id));
      // Same segment ids as the deltas: a final one missing here is still part of the answer.
      // All new ids: the final model divided the utterance afresh, so this list stands alone.
      item.segments = next.some((s) => known.has(s.id)) ? keepFinals(item.segments, next) : next;
    } else if (item.segments) {
      // No segments on the done event: its text is the whole utterance.
      item.segments = null;
    }
  }

  view(): TranscriptView {
    const finals: string[] = [];
    const interim: string[] = [];
    const all: string[] = [];
    const done: string[] = [];
    for (const item of this.items.values()) {
      if (item.segments) {
        for (const segment of item.segments) {
          (segment.final || item.done ? finals : interim).push(segment.text);
          all.push(segment.text);
          if (item.done) done.push(segment.text);
        }
      } else {
        (item.done ? finals : interim).push(item.text);
        all.push(item.text);
        if (item.done) done.push(item.text);
      }
    }
    return { finalText: join(finals), interimText: join(interim), text: join(all), doneText: join(done) };
  }
}
