import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Text } from '@/components/Text';
import { HINTS_PER_SCORED_DAILY } from '@/game';
import { haptic } from '@/haptics';
import { buyHintOffer, loadFailureReason, loadHintOffers, paymentNote, purchasesAvailable, type HintOffer } from '@/services/purchases';
import { RADIUS, SPACE, useTheme } from '@/theme';

/** How often, and how many times, the balance is read again after a purchase. */
const CHECK_EVERY_MS = 2000;
const MAX_CHECKS = 15;

type Offers = { state: 'ready'; offers: HintOffer[] } | { state: 'failed'; reason: string };

/**
 * Get hints: the balance, and hint packs to buy.
 *
 * The app starts the purchase and the server adds the hints when the store
 * confirms it, so after buying this screen reads the balance until it goes up.
 */
export default function HintsScreen() {
  const { colors, stroke } = useTheme();
  const auth = useAuth();
  const userId = auth.status === 'signed-in' ? (auth.profile?.id ?? null) : null;
  const balance = auth.profile?.hintBalance ?? null;
  const refreshProfile = auth.refreshProfile;

  // The packs, with the load they belong to. A result from an earlier load counts as still loading.
  const [attempt, setAttempt] = useState(0);
  const loadKey = `${userId ?? ''}:${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; result: Offers } | null>(null);
  const offers: Offers | { state: 'loading' } = loaded?.key === loadKey ? loaded.result : { state: 'loading' };

  const [buying, setBuying] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // The last purchase: the balance before it, the hints bought, and how often the balance was read since.
  const [bought, setBought] = useState<{ from: number; hints: number; checks: number } | null>(null);
  const arrived = bought !== null && balance !== null && balance > bought.from;
  const gaveUp = bought !== null && !arrived && bought.checks >= MAX_CHECKS;
  const waiting = bought !== null && !arrived && !gaveUp;

  useEffect(() => {
    if (!purchasesAvailable || !userId) return;
    let live = true;
    loadHintOffers(userId).then(
      (found) => live && setLoaded({ key: loadKey, result: { state: 'ready', offers: found } }),
      (error: unknown) => live && setLoaded({ key: loadKey, result: { state: 'failed', reason: loadFailureReason(error) } }),
    );
    return () => {
      live = false;
    };
  }, [userId, loadKey]);

  // Waiting for the server to add bought hints: read the balance again every few seconds.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      void refreshProfile().finally(() => setBought((b) => (b ? { ...b, checks: b.checks + 1 } : b)));
    }, CHECK_EVERY_MS);
    return () => clearTimeout(timer);
  }, [waiting, bought?.checks, refreshProfile]);

  useEffect(() => {
    if (arrived) haptic('success');
  }, [arrived]);

  const buy = async (offer: HintOffer) => {
    if (!userId || balance === null || buying || waiting) return;
    setBuying(offer.productId);
    setFailure(null);
    setBought(null);
    const outcome = await buyHintOffer(userId, offer);
    setBuying(null);
    if (outcome.status === 'bought') setBought({ from: balance, hints: offer.hints, checks: 0 });
    else if (outcome.status === 'failed') setFailure(outcome.message);
  };

  const busy = buying !== null || waiting;
  const message = failure
    ? failure
    : arrived && bought
      ? `${bought.hints} hints added. You now have ${balance}.`
      : gaveUp
        ? 'Your purchase went through, but the hints have not arrived yet. They will show up here shortly; you do not need to buy again.'
        : null;

  return (
    <Screen>
      <Heading>Hints</Heading>
      <Body>
        A hint fills in an answer for one category in a classic round. Hints cannot be used in a scored Daily Letter round.
      </Body>

      {auth.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel="Checking your account" color={colors.text} />
      ) : auth.status !== 'signed-in' ? (
        <SignInPrompt feature="Using and buying hints" />
      ) : (
        <>
          <View
            accessible
            accessibilityLabel={balance === null ? 'Hint balance unavailable' : `You have ${balance} hints`}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
            <Text style={[styles.balance, { color: colors.text }]}>{balance ?? '—'}</Text>
            <Text style={[styles.balanceLabel, { color: colors.textMuted }]}>{balance === 1 ? 'hint' : 'hints'}</Text>
          </View>
          <Body muted>
            Free: you earn {HINTS_PER_SCORED_DAILY} hint each time you play a scored Daily Letter.
          </Body>

          <Heading>Buy hints</Heading>
          {!purchasesAvailable ? (
            <Body muted>Buying hints is not available in this version of the app.</Body>
          ) : balance === null ? (
            <Body accessibilityRole="alert">Your profile could not be loaded, so hints cannot be bought right now.</Body>
          ) : offers.state === 'loading' ? (
            <ActivityIndicator accessibilityLabel="Loading hint packs" color={colors.text} />
          ) : offers.state === 'failed' ? (
            <>
              <Body accessibilityRole="alert">The hint packs could not be loaded.</Body>
              <Body muted>{offers.reason}</Body>
              <Button label="Try again" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
            </>
          ) : (
            <BoneStack>
              {offers.offers.map((offer) => (
                <Button
                  key={offer.productId}
                  label={buying === offer.productId ? 'Buying…' : `${offer.hints} hints · ${offer.price}`}
                  hint={`Buys ${offer.hints} hints for ${offer.price}`}
                  disabled={busy}
                  onPress={() => void buy(offer)}
                />
              ))}
            </BoneStack>
          )}

          {waiting ? (
            <View accessible accessibilityLiveRegion="polite" style={styles.waiting}>
              <ActivityIndicator color={colors.text} />
              <Body>Purchase complete. Adding your hints…</Body>
            </View>
          ) : null}
          {message ? (
            <Text accessibilityRole="alert" style={[styles.message, { color: colors.text }]}>
              {message}
            </Text>
          ) : null}

          {purchasesAvailable ? (
            <Body muted>
              {paymentNote} Bought hints are added to your Same-Same account and do not expire.
            </Body>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS, padding: SPACE.lg, alignItems: 'center' },
  balance: { fontSize: 56, fontWeight: '900' },
  balanceLabel: { fontSize: 18, fontWeight: '700' },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  message: { fontSize: 18, fontWeight: '700' },
});
