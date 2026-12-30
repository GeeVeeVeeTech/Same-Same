import { StyleSheet, View } from 'react-native';

import { Chips } from '@/components/Chips';
import { Body, Heading, Screen } from '@/components/Screen';
import { ALPHABET, TIMER_OPTIONS_SECONDS, availableLetters, formatTime, spokenTime, type InputMode } from '@/game';
import { useGameStore } from '@/store/gameStore';
import { SPACE } from '@/theme';

/** How a round is played. Opened from Settings. */
export default function GameSettingsScreen() {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const toggleLetter = useGameStore((s) => s.toggleLetter);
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.sm },
});
