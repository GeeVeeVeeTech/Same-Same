import { showsDark } from '../appearance';

describe('showsDark', () => {
  it('follows the device when set to system', () => {
    expect(showsDark('system', 'dark')).toBe(true);
    expect(showsDark('system', 'light')).toBe(false);
    expect(showsDark('system', null)).toBe(false);
  });

  it('ignores the device when light or dark is chosen', () => {
    for (const device of ['light', 'dark', null]) {
      expect(showsDark('light', device)).toBe(false);
      expect(showsDark('dark', device)).toBe(true);
    }
  });
});
