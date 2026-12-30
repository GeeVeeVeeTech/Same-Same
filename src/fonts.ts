/**
 * The design kit's fonts.
 *
 * - logo: the name Same-Same. Fredoka, also when the easy-read font is on.
 * - banner: the tagline, screen titles and full-width banners. Fredoka.
 * - button: buttons and letter tiles. Baloo 2.
 * - text: prompts, menus, labels and everything else. Nunito.
 *
 * With the easy-read font on (Settings), all but the logo is Lexend.
 */
export type FontRole = 'logo' | 'banner' | 'button' | 'text';

export const FONT = {
  fredoka: 'Fredoka-Bold',
  baloo: 'Baloo2-ExtraBold',
  nunito: 'Nunito-Bold',
  lexend: 'Lexend-Regular',
  lexendBold: 'Lexend-Bold',
} as const;

const KIT: Record<FontRole, string> = { logo: FONT.fredoka, banner: FONT.fredoka, button: FONT.baloo, text: FONT.nunito };

/** The font family for a piece of text. `weight` is the style's fontWeight; only Lexend has a lighter cut. */
export function fontFor(role: FontRole, easyRead: boolean, weight?: string | number): string {
  if (!easyRead || role === 'logo') return KIT[role];
  const bold = role !== 'text' || weight === 'bold' || Number(weight) >= 600;
  return bold ? FONT.lexendBold : FONT.lexend;
}
