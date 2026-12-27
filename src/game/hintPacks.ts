/**
 * Hint packs: the consumable in-app purchases that add hints to a balance.
 *
 * The product ids are the ones created in App Store Connect and attached to
 * the packages of RevenueCat's "default" offering. How many hints a product is worth is decided here, and the
 * server reads it from here when a purchase arrives. Prices live in the store,
 * never in the code.
 *
 * Pure data, shared by the app (what to show) and the server (what to credit).
 */

export interface HintPack {
  /** The store's product identifier. */
  productId: string;
  hints: number;
}

/** Smallest first. This is the order they are shown in. */
export const HINT_PACKS: readonly HintPack[] = [
  { productId: 'com.t3hg33k.samesame.hints4', hints: 4 },
  { productId: 'com.t3hg33k.samesame.hints12', hints: 12 },
  { productId: 'com.t3hg33k.samesame.hints30', hints: 30 },
];

/** The RevenueCat offering whose packages are the hint packs. */
export const HINT_OFFERING_ID = 'default';

/** Hints a product is worth, or null when it is not a hint pack. */
export function hintsForProduct(productId: unknown): number | null {
  if (typeof productId !== 'string') return null;
  return HINT_PACKS.find((p) => p.productId === productId)?.hints ?? null;
}
