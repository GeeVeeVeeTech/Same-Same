import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Appearance } from '@/appearance';
import { Button } from '@/components/Button';
import { Chips } from '@/components/Chips';
import { Body, Heading, Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { signSpeakMode, type SignSpeakMode } from '@/services';
import { useGameStore, type Settings } from '@/store/gameStore';
import { SPACE } from '@/theme';

const MODE_TEXT: Record<SignSpeakMode, string> = {
  proxy: 'Connected through the Same-Same server.',
  direct: 'Development: calling Sign-Speak directly with the key from .env.',
  mock: 'Nothing is configured, so the mock service is used.',
  unconfigured: 'Configuration error: this build has no Sign-Speak server address, so signing answers is unavailable.',
};

type ToggleKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

function SettingToggle({ field, label, detail }: { field: ToggleKey; label: string; detail?: string }) {
  const value = useGameStore((s) => s.settings[field]);
  const updateSettings = useGameStore((s) => s.updateSettings);
  return <Toggle label={label} detail={detail} value={value} onChange={(v) => updateSettings({ [field]: v })} />;
}

export default function SettingsScreen() {
  const router = useRouter();
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const resetSettings = useGameStore((s) => s.resetSettings);

  return (
    <Screen>
      <Button label="Game Settings" variant="secondary" hint="Timer, letters in play, and how you answer" onPress={() => router.push('/game-settings')} />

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
        <SettingToggle field="hapticsEnabled" label="Vibration" detail="Backs up timer warnings and round end. Everything is also shown on screen." />
        <SettingToggle field="highContrast" label="High contrast" detail="Stronger colours and thicker outlines. Your system setting is always respected." />
        <SettingToggle field="easyReadFont" label="Easy-read font" detail="Shows text in Lexend, a font made to be easier to read." />
      </View>

      <View style={styles.section}>
        <Heading>Sign-Speak</Heading>
        <Body muted>
          {MODE_TEXT[signSpeakMode]}
        </Body>
      </View>

      <Button label="Reset to defaults" variant="secondary" onPress={resetSettings} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.sm },
});
