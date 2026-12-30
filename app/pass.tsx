import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BoneStack, Button } from '@/components/Button';
import { Chips } from '@/components/Chips';
import { EmptyState } from '@/components/EmptyState';
import { Mascot } from '@/components/Mascot';
import { MatchResults } from '@/components/MatchResults';
import { RoundStartInterstitial } from '@/components/RoundStartInterstitial';
import { Body, Heading, Screen } from '@/components/Screen';
import { Text, TextInput } from '@/components/Text';
import { confirm } from '@/confirm';
import { MATCH_MAX_PLAYERS, MATCH_MIN_PLAYERS, MAX_PLAYER_NAME_LENGTH, currentPlayer, formatTime, passAndPlayResults } from '@/game';
import { resultPlayersFromPass } from '@/multiplayer/text';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, TOUCH, useTheme } from '@/theme';

const PLAYER_COUNTS = Array.from({ length: MATCH_MAX_PLAYERS - MATCH_MIN_PLAYERS + 1 }, (_, i) => MATCH_MIN_PLAYERS + i);

/**
 * Pass and play: 2 to 4 players on this phone. One screen for the whole game:
 * who is playing, each handoff, and the results. The rounds themselves are
 * played on the Play screen, which comes back here when a turn ends.
 */
export default function PassAndPlayScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const game = useGameStore((s) => s.passGame);
  const status = useGameStore((s) => s.status);
  const roundError = useGameStore((s) => s.roundError);
  const timerSeconds = useGameStore((s) => s.settings.timerSeconds);
  const startPassGame = useGameStore((s) => s.startPassGame);
  const startPassTurn = useGameStore((s) => s.startPassTurn);
  const abandonRound = useGameStore((s) => s.abandonRound);

  const [count, setCount] = useState(MATCH_MIN_PLAYERS);
  const [names, setNames] = useState<string[]>(() => Array.from({ length: MATCH_MAX_PLAYERS }, () => ''));
  const [starting, setStarting] = useState(false);

  const leave = () => {
    router.dismissTo('/');
    abandonRound();
  };

  if (roundError) {
    return (
      <Screen>
        <EmptyState title="No round to play" message={roundError} actionLabel="Back to Home" onAction={leave} />
      </Screen>
    );
  }

  // Who is playing.
  if (!game) {
    return (
      <Screen>
        <Heading>Pass and play</Heading>
        <Body>
          Everyone plays the same letter and categories on this phone, one after another. If two players give the same answer,
          neither scores for it.
        </Body>

        <View style={styles.section}>
          <Heading>Players</Heading>
          <Chips
            role="radio"
            options={PLAYER_COUNTS.map((n) => ({ value: n, label: String(n), spoken: `${n} players` }))}
            isSelected={(n) => n === count}
            onPress={setCount}
          />
        </View>

        <View style={styles.section}>
          {names.slice(0, count).map((name, i) => (
            <TextInput
              key={i}
              value={name}
              onChangeText={(text) => setNames((all) => all.map((n, j) => (j === i ? text : n)))}
              placeholder={`Player ${i + 1}`}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="done"
              maxLength={MAX_PLAYER_NAME_LENGTH}
              accessibilityLabel={`Name of player ${i + 1}`}
              style={[styles.input, { color: colors.text, borderColor: colors.border, borderWidth: stroke, backgroundColor: colors.surface }]}
            />
          ))}
        </View>

        <Body muted>
          Each player gets {formatTime(timerSeconds)}. Change the timer in Game Settings.
        </Body>
        <Button label="Start game" onPress={() => startPassGame(names.slice(0, count))} />
      </Screen>
    );
  }

  // A turn is being played (this screen was opened again part-way through): back to it.
  if (game.phase === 'playing') return status === 'playing' ? <Redirect href="/play" /> : null;

  // Everyone has played.
  const results = passAndPlayResults(game);
  if (results) {
    return (
      <Screen>
        <MatchResults letter={game.round.letter} categories={game.round.categories} players={resultPlayersFromPass(results)} />
        <BoneStack>
          <Button label="Play again" hint="A new letter and new categories, with the same players" onPress={() => startPassGame(game.players.map((p) => p.name))} />
          <Button label="Home" variant="secondary" onPress={leave} />
        </BoneStack>
      </Screen>
    );
  }

  // Hand the phone to the next player.
  const player = currentPlayer(game);
  if (!player) return null;
  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state="idle" size={160} animated />
        <Body muted>
          Player {game.turn + 1} of {game.players.length}
        </Body>
        <Text accessibilityRole="header" style={[styles.pass, { color: colors.text }]}>
          Pass the phone to {player.name}
        </Text>
        <Body style={styles.center}>
          {game.turn === 0
            ? 'The letter is shown when you start. No looking at each other\'s answers.'
            : 'Same letter, same categories. The answers so far are hidden until everyone has played.'}
        </Body>
      </View>
      <BoneStack>
        <Button label={`I'm ${player.name}. Start my round`} onPress={() => setStarting(true)} />
        <Button
          label="Quit game"
          variant="secondary"
          onPress={() => confirm('Quit this game?', 'Nobody\'s answers will be scored.', 'Quit', leave)}
        />
      </BoneStack>

      {starting ? (
        <RoundStartInterstitial
          letter={game.round.letter}
          onDone={() => {
            // The timer starts only once the interstitial is over.
            setStarting(false);
            startPassTurn();
            router.replace('/play');
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.sm },
  input: { minHeight: TOUCH, borderRadius: RADIUS, paddingHorizontal: SPACE.md, fontSize: 20 },
  hero: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.xl },
  pass: { fontSize: 30, fontWeight: '900', textAlign: 'center' },
  center: { textAlign: 'center' },
});
