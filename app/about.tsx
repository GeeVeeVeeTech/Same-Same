import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { Mascot } from '@/components/Mascot';
import { Body, Heading, Screen } from '@/components/Screen';
import { CREDITS } from '@/credits';
import { SPACE } from '@/theme';

export default function AboutScreen() {
  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state="idle" size={160} />
        <Heading style={styles.title}>Same-Same</Heading>
        <Body muted>Version {Constants.expoConfig?.version ?? '1.0.0'}</Body>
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
  title: { fontSize: 36 },
  section: { gap: SPACE.xs },
});
