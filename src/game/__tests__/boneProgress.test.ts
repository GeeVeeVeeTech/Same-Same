import { boneProgress } from '../boneProgress';

describe('boneProgress', () => {
  it('goes from 0 at the start to 1 when time is up', () => {
    expect(boneProgress(180, 180)).toBe(0);
    expect(boneProgress(180, 90)).toBe(0.5);
    expect(boneProgress(180, 0)).toBe(1);
  });
  it('starts part of the way along when a match round is opened again', () => {
    expect(boneProgress(180, 45)).toBe(0.75);
  });
  it('never leaves the track', () => {
    expect(boneProgress(180, 200)).toBe(0);
    expect(boneProgress(180, -1)).toBe(1);
    expect(boneProgress(0, 0)).toBe(1);
  });
});
