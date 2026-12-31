import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { MASCOT_LABELS, MENU_MARLEY, MENU_MARLEY_HEIGHT, MENU_MARLEY_PAWS } from '@/components/Mascot';
import { Screen } from '@/components/Screen';
import { SignInOffer } from '@/components/SignInOffer';
import { Text } from '@/components/Text';
import { TAGLINE } from '@/credits';
import { useLearnGate } from '@/learn/useLearnGate';
import { useOpening } from '@/opening/Opening';
import { useGameStore } from '@/store/gameStore';
import { SPACE, UI_SCALE, scaled, useTheme } from '@/theme';

/** From the top of the big Play bone to the top edge of its shaft, where Marley's paws rest. */
const BONE_EDGE = 12.5 * UI_SCALE;

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const prepareRound = useGameStore((s) => s.prepareRound);
  const auth = useAuth();
  // On a tablet the bones are large, so the logo and Marley take what height is left and the whole menu fits upright.
  const { height } = useWindowDimensions();
  const logoFit = UI_SCALE === 1 ? null : { maxWidth: Math.min(scaled(420), height * 0.3) };
  const marleyFit = UI_SCALE === 1 ? null : { maxWidth: Math.min(scaled(340), height * 0.21) };

  // Each launch, once Marley's opening is over: offer sign-in to a player who is signed out.
  // Only a launch that showed the opening gets it, and only once; "Not now" closes it until the next launch.
  const opening = useOpening();
  const [offered, setOffered] = useState(false);
  // Set by the offer's Sign in button until Home is left, so How to play does not open on top of the Account screen.
  const [leaving, setLeaving] = useState(false);
  const offerDue = opening.shown && !offered && (auth.status === 'loading' || auth.status === 'signed-out');
  const showOffer = offerDue && !opening.open && auth.status === 'signed-out';

  // First run: open How to play once. Finishing or skipping it records that, so it
  // does not open again; `opened` covers the moment before that is saved. It waits
  // for the sign-in offer, and for Home to be the screen in front (the player may
  // have gone to sign in).
  const learn = useLearnGate();
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (learn !== 'offer' || opened.current || offerDue || leaving) return;
      opened.current = true;
      router.push('/learn');
    }, [learn, router, offerDue, leaving]),
  );
  useFocusEffect(useCallback(() => () => setLeaving(false), []));

  return (
    <Screen headerless>
      <View style={styles.menu}>
        <View style={styles.top}>
          <View accessible accessibilityRole="header" accessibilityLabel="Same-Same" style={[styles.logo, logoFit]}>
            <Image source={require('../assets/logo.png')} fadeDuration={0} resizeMode="contain" style={styles.picture} />
          </View>
          <Text font="banner" style={[styles.tagline, { color: colors.text }]}>{TAGLINE}</Text>
        </View>
        <View>
          {/* Marley looks over the Play bone, with her paws on it. They tilt together, so she stays on its edge. Taps on her paws go to the button. */}
          <View style={styles.tilted}>
            <View
              pointerEvents="none"
              accessible
              accessibilityRole="image"
              accessibilityLabel={MASCOT_LABELS.idle}
              style={[styles.marley, marleyFit]}>
              <View style={styles.marleyPicture}>
                <Image source={MENU_MARLEY} fadeDuration={0} style={styles.picture} />
              </View>
            </View>
            <Button
              label="Play"
              big
              onPress={() => {
                prepareRound();
                router.push('/setup');
              }}
            />
          </View>
          <BoneStack>
            <Button label="How to play" variant="secondary" hint="A guided walkthrough and a practice round with no timer" onPress={() => router.push('/learn?replay=1')} />
            <Button label="Daily Letter" variant="secondary" hint="One letter a day, the same for everyone" onPress={() => router.push('/daily')} />
            <Button label="Multiplayer" variant="secondary" hint="Pass and play on this phone, or a match against other players" onPress={() => router.push('/multiplayer')} />
            {auth.status !== 'unconfigured' ? (
              <Button
                label={auth.status === 'signed-in' ? (auth.profile ? `Account: ${auth.profile.displayName}` : 'Account') : 'Sign in'}
                variant="secondary"
                onPress={() => router.push('/account')}
              />
            ) : null}
            <Button label="Settings" variant="secondary" onPress={() => router.push('/settings')} />
            <Button label="About" variant="secondary" onPress={() => router.push('/about')} />
          </BoneStack>
        </View>
      </View>
      {showOffer ? (
        <SignInOffer
          onSignIn={() => {
            setLeaving(true);
            setOffered(true);
            router.push('/account');
          }}
          onNotNow={() => setOffered(true)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // On a tall screen the logo moves up and the bones move down.
  menu: { flexGrow: 1, justifyContent: 'space-evenly', gap: SPACE.sm },
  top: { alignItems: 'center', gap: SPACE.xs },
  logo: { width: '88%', maxWidth: scaled(420), aspectRatio: 1002 / 260 },
  tagline: { fontSize: 22, textAlign: 'center' },
  // The margin keeps the lower end of the tilted bone off the bone below.
  tilted: { transform: [{ rotate: '-2deg' }], transformOrigin: 'bottom', marginBottom: 5 },
  // This box ends at the bone's edge. The picture is taller by her paws, which hang out of it over the bone.
  marley: {
    alignSelf: 'center',
    width: '74%',
    maxWidth: scaled(340),
    aspectRatio: 1 / (MENU_MARLEY_HEIGHT - MENU_MARLEY_PAWS),
    marginBottom: -BONE_EDGE,
    zIndex: 1,
  },
  marleyPicture: { position: 'absolute', top: 0, left: 0, right: 0, aspectRatio: 1 / MENU_MARLEY_HEIGHT },
  picture: { width: '100%', height: '100%' },
});
