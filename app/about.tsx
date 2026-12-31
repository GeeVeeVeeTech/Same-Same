import Constants from 'expo-constants';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Body, Heading, Screen } from '@/components/Screen';
import { CREDITS, TAGLINE } from '@/credits';
import { MarleyLine } from '@/opening/MarleyLine';
import { LINES } from '@/opening/lines';
import { SPACE, scaled } from '@/theme';

export default function AboutScreen() {
  // A new key starts her signing again.
  const [play, setPlay] = useState(0);
  return (
    <Screen>
      <View style={styles.hero}>
        <View accessible accessibilityRole="header" accessibilityLabel="Same-Same" style={styles.logo}>
          <Image source={require('../assets/logo.png')} fadeDuration={0} resizeMode="contain" style={styles.picture} />
        </View>
        <Body font="banner">{TAGLINE}</Body>
        <Body muted>Version {Constants.expoConfig?.version ?? '1.0.0'}</Body>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Marley signs: ${LINES.thanks.text}`}
          accessibilityHint="Plays it again"
          onPress={() => setPlay((n) => n + 1)}
          style={styles.marley}>
          {/* Taps go to the button, not to the web view she is drawn in. */}
          <View pointerEvents="none" style={styles.fill}>
            <MarleyLine key={play} line="thanks" style={styles.fill} />
          </View>
        </Pressable>
        {/* Screen readers get these words from Marley's label. */}
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Body muted style={styles.caption}>{LINES.thanks.text.replace('. ', '.\n')}</Body>
        </View>
      </View>

      <Body>
        A word game for everyone at the table. Roll a letter, get a list of categories, and answer each one before the
        timer runs out. Type your answers or sign them in ASL.
      </Body>

      <View style={styles.section}>
        <Heading>Credits</Heading>
        <Body>
          Created by {CREDITS.createdBy}, with {CREDITS.createdWith.join(' and ')}.
        </Body>
        <Body>Built by {CREDITS.builtBy}.</Body>
        <Body>Made for the {CREDITS.createdFor}.</Body>
      </View>

      <View style={styles.section}>
        <Heading>Marley</Heading>
        <Body>
          Marley, the mascot, is {CREDITS.marleyOwner}&apos;s fawn Akita. She cheers you on while you play.
        </Body>
      </View>

      <View style={styles.section}>
        <Heading>Sign language recognition (SLR)</Heading>
        <Body>
          SLR is provided by Sign-Speak. When you sign an answer, the video is sent to
          Sign-Speak for processing. The app does not save it.
        </Body>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.lg },
  marley: { alignSelf: 'stretch', height: scaled(300) },
  fill: { flex: 1 },
  caption: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  logo: { width: '88%', maxWidth: scaled(420), aspectRatio: 1002 / 260 },
  picture: { width: '100%', height: '100%' },
  section: { gap: SPACE.xs },
});
