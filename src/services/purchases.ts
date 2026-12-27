/**
 * Buying hint packs, from the app's side (RevenueCat, iOS only for now).
 *
 * The app only starts a purchase. It never adds hints: RevenueCat checks the
 * purchase with Apple and tells our server (src/server/purchases.ts), which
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

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY?.trim() || undefined;

/** This build can sell hint packs: iOS, with a RevenueCat key. Android and web: everything here does nothing. */
export const purchasesAvailable = Platform.OS === 'ios' && IOS_KEY !== undefined;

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
  if (!purchasesAvailable || !IOS_KEY) return false;
  try {
    if (!(await Purchases.isConfigured())) Purchases.configure({ apiKey: IOS_KEY });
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

export async function loadHintOffers(userId: string): Promise<HintOffer[]> {
  await ready(userId);
  const offerings = await Purchases.getOfferings();
  const offering = offerings.all[HINT_OFFERING_ID] ?? offerings.current;
  return offersFrom(HINT_PACKS, offering?.availablePackages ?? []);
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
