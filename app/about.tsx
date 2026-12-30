import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { Mascot } from '@/components/Mascot';
import { Body, Heading, Screen } from '@/components/Screen';
import { CREDITS, TAGLINE } from '@/credits';
import { SPACE } from '@/theme';

export default function AboutScreen() {
  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state="idle" size={160} />
        <Heading font="logo" style={styles.title}>Same-Same</Heading>
        <Body font="banner">{TAGLINE}</Body>
        <Body muted>Version {Constants.expoConfig?.version ?? '1.0.0'}</Body>
      </View>

      <Body>
        A word game for everyone at the table. Roll a letter, get a list of categories, and answer each one before the
        timer runs out. Type your answers or sign them in ASL.
      </Body>

      <View style={styles.section}>
        <Heading>Credits</Heading>
        <Body>Built by {CREDITS.builtBy}</Body>
        <Body>Written by {CREDITS.writtenBy}</Body>
        <Body>Co-written with {CREDITS.coWrittenWith.join(' and ')}</Body>
        <Body>Created for the {CREDITS.createdFor}</Body>
      </View>

      <View style={styles.section}>
        <Heading>Marley</Heading>
        <Body>
          Marley, the mascot, is a fawn Akita based on the creator&apos;s dog. She cheers you on while you play.
        </Body>
      </View>

      <View style={styles.section}>
        <Heading>Sign recognition</Heading>
        <Body>
          ASL recognition is provided by Sign-Speak. When you sign an answer, the video clip is sent
          to Sign-Speak to be recognized. The app does not save it.
        </Body>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.lg },
  title: { fontSize: 36 },
  section: { gap: SPACE.xs },
});
