import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import type { MatchMode } from '@/game';
import { matchStatusText, modeLabel } from '@/multiplayer/text';
import { fetchMatches, findMatch, type MatchSummary } from '@/services/matches';
import { SPACE, useTheme } from '@/theme';

/** Multiplayer: pass and play on this phone, or a turn-based match against other players. */
export default function MultiplayerScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';

  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [finding, setFinding] = useState<MatchMode | null>(null);
  const [findError, setFindError] = useState<string | null>(null);

  // Read the list each time the screen is shown: a match changes while the player is away playing it.
  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      let alive = true;
      void fetchMatches().then((result) => {
        if (!alive) return;
        if (result.ok) {
          setMatches(result.data.matches);
          setListError(null);
        } else {
          setListError(result.message);
        }
      });
      return () => {
        alive = false;
      };
    }, [signedIn]),
  );

  const open = (id: string) => router.push({ pathname: '/match', params: { id } });

  const find = (mode: MatchMode) => {
    if (finding) return;
    setFinding(mode);
    setFindError(null);
    void findMatch(mode)
      .then((result) => {
        if (result.ok) open(result.data.match.id);
        else setFindError(result.message);
      })
      .finally(() => setFinding(null));
  };

  return (
    <Screen>
      <Heading>Multiplayer</Heading>
      <Body>
        Everyone plays the same letter and categories. An answer only you gave scores a point. If two players give the same
        answer, neither scores for it.
      </Body>

      <View style={styles.section}>
        <Heading>On this phone</Heading>
        <Button label="Pass and play" hint="2 to 4 players take turns on this phone" onPress={() => router.push('/pass')} />
      </View>

      <View style={styles.section}>
        <Heading>Online</Heading>
        {auth.status === 'unconfigured' ? (
          <Body muted>Online matches are not available in this version of the app.</Body>
        ) : auth.status === 'loading' ? (
          <ActivityIndicator accessibilityLabel="Checking your account" color={colors.text} />
        ) : !signedIn ? (
          <SignInPrompt feature="Playing online" />
        ) : (
          <>
            <Body muted>
              You are matched with other players. Everyone plays the round on their own time, and the results come when all
              have played.
            </Body>
            <BoneStack>
              <Button
                label={finding === '1v1' ? 'Finding a player…' : '1v1'}
                hint="A match against one other player"
                disabled={finding !== null}
                onPress={() => find('1v1')}
              />
              <Button
                label={finding === 'group' ? 'Finding players…' : 'Group (up to 4)'}
                hint="A match with up to four players"
                disabled={finding !== null}
                onPress={() => find('group')}
              />
            </BoneStack>
            {findError ? <Body accessibilityRole="alert">{findError}</Body> : null}
          </>
        )}
      </View>

      {signedIn ? (
        <View style={styles.section}>
          <Heading>Your matches</Heading>
          {listError ? (
            <Body accessibilityRole="alert">Your matches could not be loaded: {listError}</Body>
          ) : matches === null ? (
            <ActivityIndicator accessibilityLabel="Loading your matches" color={colors.text} />
          ) : matches.length === 0 ? (
            <Body muted>No matches yet.</Body>
          ) : (
            <BoneStack>
              {matches.map((match) => (
                <Button
                  key={match.id}
                  label={`${modeLabel(match.mode)} · ${matchStatusText(match)}`}
                  variant="secondary"
                  hint="Opens this match"
                  onPress={() => open(match.id)}
                />
              ))}
            </BoneStack>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.md },
});
