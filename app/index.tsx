import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { MASCOT_LABELS, MENU_MARLEY, MENU_MARLEY_HEIGHT, MENU_MARLEY_PAWS } from '@/components/Mascot';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TAGLINE } from '@/credits';
import { useLearnGate } from '@/learn/useLearnGate';
import { useGameStore } from '@/store/gameStore';
import { SPACE, useTheme } from '@/theme';

/** From the top of the big Play bone to the top edge of its shaft, where Marley's paws rest. */
const BONE_EDGE = 12.5;

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const prepareRound = useGameStore((s) => s.prepareRound);
  const auth = useAuth();

  // First run: open How to play once. Finishing or skipping it records that, so it
  // does not open again; `opened` covers the moment before that is saved.
  const learn = useLearnGate();
  const opened = useRef(false);
  useEffect(() => {
    if (learn !== 'offer' || opened.current) return;
    opened.current = true;
    router.push('/learn');
  }, [learn, router]);

  return (
    <Screen headerless>
      <View style={styles.menu}>
        <View style={styles.top}>
          <View accessible accessibilityRole="header" accessibilityLabel="Same-Same" style={styles.logo}>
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
              style={styles.marley}>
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
            <Button label="Settings" variant="secondary" onPress={() => router.push('/settings')} />
            <Button label="About" variant="secondary" onPress={() => router.push('/about')} />
            {auth.status !== 'unconfigured' ? (
              <Button
                label={auth.status === 'signed-in' ? (auth.profile ? `Account: ${auth.profile.displayName}` : 'Account') : 'Sign in'}
                variant="secondary"
                onPress={() => router.push('/account')}
              />
            ) : null}
          </BoneStack>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // On a tall screen the logo moves up and the bones move down.
  menu: { flexGrow: 1, justifyContent: 'space-evenly', gap: SPACE.sm },
  top: { alignItems: 'center', gap: SPACE.xs },
  logo: { width: '88%', maxWidth: 420, aspectRatio: 1002 / 260 },
  tagline: { fontSize: 22, textAlign: 'center' },
  // The margin keeps the lower end of the tilted bone off the bone below.
  tilted: { transform: [{ rotate: '-2deg' }], transformOrigin: 'bottom', marginBottom: 5 },
  // This box ends at the bone's edge. The picture is taller by her paws, which hang out of it over the bone.
  marley: {
    alignSelf: 'center',
    width: '74%',
    maxWidth: 340,
    aspectRatio: 1 / (MENU_MARLEY_HEIGHT - MENU_MARLEY_PAWS),
    marginBottom: -BONE_EDGE,
    zIndex: 1,
  },
  marleyPicture: { position: 'absolute', top: 0, left: 0, right: 0, aspectRatio: 1 / MENU_MARLEY_HEIGHT },
  picture: { width: '100%', height: '100%' },
});
