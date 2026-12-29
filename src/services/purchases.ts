/**
 * Buying hint packs, from the app's side (RevenueCat, on iOS and Android).
 *
 * The app only starts a purchase. It never adds hints: RevenueCat checks the
 * purchase with the store and tells our server (src/server/purchases.ts), which
 * credits the balance. So after a purchase the app waits for the balance on
 * the profile to go up.
 *
 * Every purchase is made as the RevenueCat customer whose id is the player's
 * account id. That id is how the server knows whose hints they are, so the
 * customer follows sign-in and sign-out, and is checked again before a purchase.
 */
import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';

import { HINT_OFFERING_ID, HINT_PACKS, type HintPack } from '@/game';

/** The RevenueCat public key for a platform: each store has its own. Web has none. */
export function apiKeyFor(os: string, keys: { ios?: string; android?: string }): string | undefined {
  const key = os === 'ios' ? keys.ios : os === 'android' ? keys.android : undefined;
  return key?.trim() || undefined;
}

const API_KEY = apiKeyFor(Platform.OS, {
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});

/** This build can sell hint packs: iOS or Android, with that store's RevenueCat key. Otherwise everything here does nothing. */
export const purchasesAvailable = API_KEY !== undefined;

/** Who takes the payment, for the note on the Hints screen. */
export const paymentNote =
  Platform.OS === 'android'
    ? 'Payment is taken by Google through your Google Play account.'
    : 'Payment is taken by Apple through your App Store account.';

export interface HintOffer extends HintPack {
  /** The price as the store formats it for the player's country, e.g. "$0.99". */
  price: string;
  package: PurchasesPackage;
}

export type PurchaseOutcome =
  | { status: 'bought' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

/** Packs in HINT_PACKS order, with the store's price. Packs the offering does not hold are left out. */
export function offersFrom(packs: readonly HintPack[], packages: readonly PurchasesPackage[]): HintOffer[] {
  return packs.flatMap((pack) => {
    const found = packages.find((p) => p.product.identifier === pack.productId);
    return found ? [{ ...pack, price: found.product.priceString, package: found }] : [];
  });
}

/** Starts RevenueCat once. False when this build cannot sell anything, or it could not start. */
async function configured(): Promise<boolean> {
  if (!API_KEY) return false;
  try {
    if (!(await Purchases.isConfigured())) Purchases.configure({ apiKey: API_KEY });
    return true;
  } catch {
    // E.g. Expo Go, which has no store. The Hints screen then reports that packs could not be loaded.
    return false;
  }
}

/**
 * Keeps the RevenueCat customer in step with who is signed in. Called at app
 * start and on every sign-in and sign-out (AuthProvider). Never throws.
 */
export async function syncPurchasesUser(userId: string | null): Promise<void> {
  try {
    if (!(await configured())) return;
    if (userId) {
      if ((await Purchases.getAppUserID()) !== userId) await Purchases.logIn(userId);
    } else if (!(await Purchases.isAnonymous())) {
      await Purchases.logOut();
    }
  } catch {
    // A purchase checks the customer again before it starts (ready).
  }
}

/** Makes the signed-in player the RevenueCat customer, or throws. */
async function ready(userId: string): Promise<void> {
  if (!(await configured())) throw new Error('Purchases are not available in this build.');
  if ((await Purchases.getAppUserID()) !== userId) await Purchases.logIn(userId);
}

/** Why the packs could not be loaded, in words: RevenueCat's own message and code when it gave one. */
export function loadFailureReason(error: unknown): string {
  const e = error as { message?: unknown; code?: unknown; underlyingErrorMessage?: unknown } | null;
  const parts = [e?.message, e?.underlyingErrorMessage].filter((p): p is string => typeof p === 'string' && p.trim() !== '');
  const text = [...new Set(parts.map((p) => p.trim()))].join(' ');
  const code = typeof e?.code === 'string' || typeof e?.code === 'number' ? ` (code ${e.code})` : '';
  return text ? `${text}${code}` : `The store gave no reason${code}.`;
}

/** The packs on sale. Throws, with the reason as the message, when there are none to show. */
export async function loadHintOffers(userId: string): Promise<HintOffer[]> {
  await ready(userId);
  const offerings = await Purchases.getOfferings();
  const offering = offerings.all[HINT_OFFERING_ID] ?? offerings.current;
  if (!offering) throw new Error(`RevenueCat has no "${HINT_OFFERING_ID}" offering for this app.`);
  const offers = offersFrom(HINT_PACKS, offering.availablePackages);
  if (offers.length === 0) {
    const got = offering.availablePackages.map((p) => p.product.identifier).join(', ');
    throw new Error(
      got
        ? `The "${offering.identifier}" offering holds none of the hint packs. It holds: ${got}.`
        : `The store returned no products for the "${offering.identifier}" offering.`,
    );
  }
  return offers;
}

export async function buyHintOffer(userId: string, offer: HintOffer): Promise<PurchaseOutcome> {
  try {
    await ready(userId);
    await Purchases.purchasePackage(offer.package);
    return { status: 'bought' };
  } catch (error) {
    if ((error as { userCancelled?: boolean | null } | null)?.userCancelled) return { status: 'cancelled' };
    return { status: 'failed', message: 'The purchase did not go through. You have not been charged for it.' };
  }
}
