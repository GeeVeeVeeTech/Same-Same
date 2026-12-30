import { useRouter } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';

import type { Appearance } from '@/appearance';
import { Button } from '@/components/Button';
import { Chips } from '@/components/Chips';
import { Body, Heading, Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { ALPHABET, TIMER_OPTIONS_SECONDS, availableLetters, formatTime, spokenTime, type InputMode } from '@/game';
import { signSpeakMode, type SignSpeakMode } from '@/services';
import { useGameStore, type Settings } from '@/store/gameStore';
import { SPACE, TOUCH, useTheme } from '@/theme';

const MODE_TEXT: Record<SignSpeakMode, string> = {
  proxy: 'Connected through the Same-Same server.',
  direct: 'Development: calling Sign-Speak directly with the key from .env.',
  mock: 'Nothing is configured, so the mock service is used.',
  unconfigured: 'Configuration error: this build has no Sign-Speak server address, so signing answers is unavailable.',
};

type ToggleKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

function Toggle({ field, label, detail }: { field: ToggleKey; label: string; detail?: string }) {
  const { colors } = useTheme();
  const value = useGameStore((s) => s.settings[field]);
  const updateSettings = useGameStore((s) => s.updateSettings);
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleText}>
        <Text style={[styles.toggleLabel, { color: colors.text }]}>{label}</Text>
        {detail ? <Text style={[styles.toggleDetail, { color: colors.textOnHill }]}>{detail}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={(v) => updateSettings({ [field]: v })}
        accessibilityLabel={label}
        accessibilityHint={detail}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const toggleLetter = useGameStore((s) => s.toggleLetter);
  const resetSettings = useGameStore((s) => s.resetSettings);
  const inPlay = availableLetters(settings.excludedLetters);

  return (
    <Screen>
      <View style={styles.section}>
        <Heading>Timer</Heading>
        <Chips
          role="radio"
          options={TIMER_OPTIONS_SECONDS.map((s) => ({ value: s, label: formatTime(s), spoken: spokenTime(s) }))}
          isSelected={(s) => s === settings.timerSeconds}
          onPress={(s) => updateSettings({ timerSeconds: s })}
        />
      </View>

      <View style={styles.section}>
        <Heading>Letters in play</Heading>
        <Body muted>
          Marked letters can be rolled. Hard letters are off by default. {inPlay.length} of 26 in play.
        </Body>
        <Chips
          role="checkbox"
          tiles
          options={ALPHABET.map((l) => ({ value: l, label: l, spoken: `Letter ${l}` }))}
          isSelected={(l) => inPlay.includes(l)}
          onPress={toggleLetter}
        />
      </View>

      <View style={styles.section}>
        <Heading>Default way to answer</Heading>
        <Chips<InputMode>
          role="radio"
          options={[
            { value: 'keyboard', label: 'Type' },
            { value: 'asl', label: 'Sign (camera)' },
          ]}
          isSelected={(m) => m === settings.defaultInputMode}
          onPress={(m) => updateSettings({ defaultInputMode: m })}
        />
        <Body muted>You can still switch for each answer during a round.</Body>
      </View>

      <View style={styles.section}>
        <Heading>Appearance</Heading>
        <Chips<Appearance>
          role="radio"
          options={[
            { value: 'light', label: 'Light mode' },
            { value: 'dark', label: 'Dark mode' },
            { value: 'system', label: 'Follow system settings' },
          ]}
          isSelected={(a) => a === settings.appearance}
          onPress={(a) => updateSettings({ appearance: a })}
        />
      </View>

      <View style={styles.section}>
        <Heading>Feedback</Heading>
        <Toggle field="hapticsEnabled" label="Vibration" detail="Backs up timer warnings and round end. Everything is also shown on screen." />
        <Toggle field="highContrast" label="High contrast" detail="Stronger colours and thicker outlines. Your system setting is always respected." />
        <Toggle field="easyReadFont" label="Easy-read font" detail="Shows text in Lexend, a font made to be easier to read." />
      </View>

      <View style={styles.section}>
        <Heading>Sign-Speak</Heading>
        <Body muted>
          {MODE_TEXT[signSpeakMode]}
        </Body>
        <Toggle field="useMockAsl" label="Use mock service" detail="Fake sign recognition, with no camera clip sent anywhere. For development and demos." />
      </View>

      <View style={styles.section}>
        <Heading>Learn to play</Heading>
        <Body muted>How to play, signing to the camera, fingerspelling, and a practice round with no timer.</Body>
        <Button label="Open Learn to play" variant="secondary" onPress={() => router.push('/learn?replay=1')} />
      </View>

      <Button label="Reset to defaults" variant="secondary" onPress={resetSettings} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH },
  toggleText: { flex: 1 },
  toggleLabel: { fontSize: 18, fontWeight: '700' },
  toggleDetail: { fontSize: 15 },
});
