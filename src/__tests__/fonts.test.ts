import { FONT, fontFor } from '../fonts';

describe('fontFor', () => {
  it('uses the design kit fonts', () => {
    expect(fontFor('logo', false)).toBe(FONT.fredoka);
    expect(fontFor('banner', false)).toBe(FONT.fredoka);
    expect(fontFor('button', false)).toBe(FONT.baloo);
    expect(fontFor('text', false)).toBe(FONT.nunito);
    expect(fontFor('text', false, '400')).toBe(FONT.nunito);
  });

  it('uses Lexend for all but the logo when the easy-read font is on', () => {
    expect(fontFor('logo', true)).toBe(FONT.fredoka);
    expect(fontFor('banner', true)).toBe(FONT.lexendBold);
    expect(fontFor('button', true)).toBe(FONT.lexendBold);
  });

  it('keeps bold and regular apart in Lexend', () => {
    expect(fontFor('text', true)).toBe(FONT.lexend);
    expect(fontFor('text', true, '400')).toBe(FONT.lexend);
    expect(fontFor('text', true, '700')).toBe(FONT.lexendBold);
    expect(fontFor('text', true, 'bold')).toBe(FONT.lexendBold);
  });
});
