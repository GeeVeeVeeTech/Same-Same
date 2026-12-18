import { crossedWarningMark, formatTime, secondsRemaining, spokenTime, timerPhase } from '../timer';

describe('timer', () => {
  it('formats mm:ss', () => {
    expect(formatTime(180)).toBe('3:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(-4)).toBe('0:00');
  });

  it('describes time for screen readers', () => {
    expect(spokenTime(180)).toBe('3 minutes');
    expect(spokenTime(61)).toBe('1 minute 1 second');
    expect(spokenTime(0)).toBe('0 seconds');
  });

  it('derives remaining seconds from the clock and never goes negative', () => {
    expect(secondsRemaining(10_000, 0)).toBe(10);
    expect(secondsRemaining(10_000, 9_001)).toBe(1);
    expect(secondsRemaining(10_000, 10_000)).toBe(0);
    expect(secondsRemaining(10_000, 99_000)).toBe(0);
  });

  it('moves through phases', () => {
    expect(timerPhase(31)).toBe('normal');
    expect(timerPhase(30)).toBe('warning');
    expect(timerPhase(10)).toBe('critical');
    expect(timerPhase(0)).toBe('done');
  });

  it('reports each warning mark once, as it is crossed', () => {
    expect(crossedWarningMark(61, 60)).toBe(60);
    expect(crossedWarningMark(60, 59)).toBeNull();
    expect(crossedWarningMark(31, 30)).toBe(30);
    expect(crossedWarningMark(11, 10)).toBe(10);
    expect(crossedWarningMark(100, 99)).toBeNull();
  });

  it('reports the most urgent mark after a long gap, and none at zero', () => {
    expect(crossedWarningMark(90, 8)).toBe(10);
    expect(crossedWarningMark(90, 0)).toBeNull();
  });
});
