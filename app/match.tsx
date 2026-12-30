import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Mascot } from '@/components/Mascot';
import { MatchResults } from '@/components/MatchResults';
import { RoundStartInterstitial } from '@/components/RoundStartInterstitial';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Text } from '@/components/Text';
import { formatTime, spokenTime } from '@/game';
import { modeLabel, resultPlayersFromMatch, seatStateText } from '@/multiplayer/text';
import {
  NO_PLAYERS_TEXT,
  canStartRound,
  fetchMatch,
  findMatch,
  matchAnswersFrom,
  roundFromMatch,
  startMatchRound,
  submitMatchAnswers,
  type MatchRoundStart,
  type MatchSummary,
} from '@/services/matches';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

/** How often the match is read again: while it is looking for players, and while the others are playing. */
const FILLING_POLL_MS = 3000;
const WAITING_POLL_MS = 15000;

/**
 * One turn-based match, from looking for players to the results. The round is
 * played on the Play screen, which comes back here; this screen then sends the
 * answers.
 */
export default function MatchScreen() {
  const { id: param } = useLocalSearchParams<{ id?: string }>();
  const id = typeof param === 'string' ? param : '';
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';

  const startRound = useGameStore((s) => s.startMatchRound);
  const abandonRound = useGameStore((s) => s.abandonRound);
  // A round for this match has just been played and its answers are still on the phone.
  const unsent = useGameStore((s) => s.mode === 'match' && s.matchId === id && s.status === 'finished');

  const [loaded, setLoaded] = useState<MatchSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<'start' | 'send' | 'find' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState<MatchRoundStart | null>(null);

  // A match from another id (this screen is reused when "Try again" opens a new match) is not shown.
  const match = loaded && loaded.id === id ? loaded : null;

  useEffect(() => {
    if (!signedIn || !id) return;
    let alive = true;
    void fetchMatch(id).then((result) => {
      if (!alive) return;
      if (result.ok) {
        setLoaded(result.data.match);
        setLoadError(null);
      } else {
        setLoadError(result.message);
      }
    });
    return () => {
      alive = false;
    };
  }, [signedIn, id, reads]);

  const filling = match !== null && match.status === 'open' && match.joinsCloseAt !== null;
  const waitingForOthers = match !== null && (match.status === 'open' || match.status === 'full') && !filling && match.me.state !== 'waiting' && match.me.state !== 'playing';

  // Read again while something is about to change without the player doing anything.
  useEffect(() => {
    if (!filling && !waitingForOthers) return;
    const timer = setInterval(() => setReads((n) => n + 1), filling ? FILLING_POLL_MS : WAITING_POLL_MS);
    return () => clearInterval(timer);
  }, [filling, waitingForOthers]);

  // The countdown to the match beginning.
  useEffect(() => {
    if (!filling) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [filling]);

  const send = useCallback(() => {
    const game = useGameStore.getState();
    if (game.mode !== 'match' || game.matchId !== id || game.status !== 'finished' || !game.round) return;
    setBusy('send');
    setProblem(null);
    void submitMatchAnswers(id, matchAnswersFrom(game.round, game.answers))
      .then((result) => {
        if (result.ok) {
          setLoaded(result.data.match);
          abandonRound();
        } else if (result.code === 'already_played' || result.code === 'too_late' || result.code === 'match_over') {
          // The server will never take these answers. Drop them and show the match as it is.
          abandonRound();
          setProblem(result.code === 'already_played' ? null : 'Your answers arrived too late to count.');
          setReads((n) => n + 1);
        } else {
          setProblem(result.message);
        }
      })
      .finally(() => setBusy(null));
  }, [id, abandonRound]);

  // Send the answers once when the round ends. If that fails the player sends them again with the button.
  const autoSent = useRef<string | null>(null);
  useEffect(() => {
    if (!unsent || !signedIn || autoSent.current === id) return;
    autoSent.current = id;
    void Promise.resolve().then(send);
  }, [unsent, signedIn, id, send]);

  const start = () => {
    if (busy) return;
    setBusy('start');
    setProblem(null);
    void startMatchRound(id)
      .then((result) => {
        if (result.ok) {
          setStarting(result.data);
        } else {
          setProblem(result.message);
          setReads((n) => n + 1);
        }
      })
      .finally(() => setBusy(null));
  };

  const findAnother = (mode: MatchSummary['mode']) => {
    if (busy) return;
    setBusy('find');
    setProblem(null);
    void findMatch(mode)
      .then((result) => {
        if (result.ok) router.replace({ pathname: '/match', params: { id: result.data.match.id } });
        else setProblem(result.message);
      })
      .finally(() => setBusy(null));
  };

  const back = () => router.dismissTo('/multiplayer');

  if (auth.status === 'loading') {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel="Checking your account" color={colors.text} />
      </Screen>
    );
  }
  if (!signedIn) {
    return (
      <Screen>
        <SignInPrompt feature="Playing online" />
      </Screen>
    );
  }

  // The answers of a played round have not reached the server yet. Nothing else matters until they have.
  if (unsent) {
    return (
      <Screen>
        <View style={styles.hero}>
          <Mascot state={problem ? 'retry' : 'thinking'} size={140} animated />
          <Heading>{problem ? 'Your answers were not sent' : 'Sending your answers…'}</Heading>
          {problem ? <Body accessibilityRole="alert" style={styles.center}>{problem}</Body> : <ActivityIndicator color={colors.text} />}
        </View>
        {problem ? <Button label={busy === 'send' ? 'Sending…' : 'Send again'} disabled={busy !== null} onPress={send} /> : null}
      </Screen>
    );
  }

  if (!match) {
    return (
      <Screen>
        {loadError || !id ? (
          <EmptyState
            title="Match not loaded"
            message={loadError ?? 'That match was not found.'}
            actionLabel="Try again"
            onAction={() => {
              setLoadError(null);
              setReads((n) => n + 1);
            }}
            secondaryLabel="Back"
            onSecondary={back}
          />
        ) : (
          <ActivityIndicator accessibilityLabel="Loading the match" color={colors.text} />
        )}
      </Screen>
    );
  }

  if (match.status === 'cancelled') {
    return (
      <Screen>
        <EmptyState
          title="No game this time"
          message={NO_PLAYERS_TEXT}
          actionLabel={busy === 'find' ? 'Finding players…' : 'Try again'}
          onAction={() => findAnother(match.mode)}
          secondaryLabel="Back"
          onSecondary={back}
        />
        {problem ? <Body accessibilityRole="alert">{problem}</Body> : null}
      </Screen>
    );
  }

  if (match.status === 'finished' && match.results) {
    return (
      <Screen>
        <MatchResults letter={match.letter ?? ''} categories={match.results.categories} players={resultPlayersFromMatch(match)} />
        <BoneStack>
          <Button label={busy === 'find' ? 'Finding players…' : `Play another ${modeLabel(match.mode)} match`} disabled={busy !== null} onPress={() => findAnother(match.mode)} />
          <Button label="Back to Multiplayer" variant="secondary" onPress={back} />
        </BoneStack>
        {problem ? <Body accessibilityRole="alert">{problem}</Body> : null}
      </Screen>
    );
  }

  const secondsToBegin = match.joinsCloseAt ? Math.max(0, Math.ceil((Date.parse(match.joinsCloseAt) - now) / 1000)) : 0;
  const others = match.players.filter((p) => !p.me);
  const stillToPlay = others.filter((p) => p.state === 'waiting' || p.state === 'playing').length;
  const canStart = canStartRound(match);
  const resume = !filling && match.me.state === 'playing';

  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state={filling ? 'thinking' : canStart || resume ? 'alert' : 'idle'} size={140} animated />
        <Heading>{modeLabel(match.mode)} match</Heading>
        {filling ? (
          <>
            <Text
              accessible
              accessibilityRole="timer"
              accessibilityLabel={`The match begins in ${spokenTime(secondsToBegin)} at the latest`}
              style={[styles.count, { color: colors.text }]}>
              {formatTime(secondsToBegin)}
            </Text>
            <Body style={styles.center}>
              {others.length === 0
                ? 'Looking for players…'
                : `Looking for more players. ${match.openSeats} ${match.openSeats === 1 ? 'seat' : 'seats'} left.`}
            </Body>
            <Body muted style={styles.center}>
              The match begins when it is full, or when the time is up with whoever has joined.
            </Body>
          </>
        ) : canStart ? (
          <Body style={styles.center}>
            The match has begun. Play your round whenever you are ready
            {match.me.startBy ? `, before ${new Date(match.me.startBy).toLocaleString()}` : ''}. The letter is shown when you start.
          </Body>
        ) : resume ? (
          <Body style={styles.center}>Your round is in progress and its clock is running. Go back in to finish it.</Body>
        ) : match.me.state === 'forfeit' ? (
          <Body style={styles.center}>You ran out of time to play this match. It goes on without you, and you score 0.</Body>
        ) : match.status === 'finished' ? (
          <ActivityIndicator accessibilityLabel="Loading the results" color={colors.text} />
        ) : (
          <Body style={styles.center}>
            Your answers are in. {stillToPlay > 0 ? `Waiting for ${stillToPlay} more ${stillToPlay === 1 ? 'player' : 'players'}.` : 'Working out the scores…'}{' '}
            The results show here when everyone has played.
          </Body>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
        {match.players.map((p) => (
          <View key={p.seat} accessible style={styles.playerRow}>
            <Text style={[styles.playerName, { color: colors.text }]} numberOfLines={1}>
              {p.name}
              {p.me ? ' (you)' : ''}
            </Text>
            <Text style={[styles.playerState, { color: colors.textMuted }]}>{filling ? 'Joined' : seatStateText(p.state, p.me)}</Text>
          </View>
        ))}
        {Array.from({ length: match.openSeats }, (_, i) => (
          <View key={`open-${i}`} accessible style={styles.playerRow}>
            <Text style={[styles.playerName, { color: colors.textMuted }]}>Open seat</Text>
            <Text style={[styles.playerState, { color: colors.textMuted }]}>Waiting</Text>
          </View>
        ))}
      </View>

      {canStart || resume ? (
        <Button
          label={busy === 'start' ? 'Starting…' : resume ? 'Continue my round' : 'Start my round'}
          disabled={busy !== null}
          hint={resume ? 'Opens your round with the time that is left' : 'Shows the letter and starts your clock'}
          onPress={start}
        />
      ) : null}
      {problem ? <Body accessibilityRole="alert">{problem}</Body> : null}
      <Button label="Back to Multiplayer" variant="secondary" onPress={back} />
      {filling ? <Body muted>You can leave this screen. Your seat is kept, and the match is in your list.</Body> : null}

      {starting ? (
        <RoundStartInterstitial
          letter={starting.round.letter}
          onDone={() => {
            // The clock on the phone starts once the interstitial is over.
            const begun = starting;
            setStarting(null);
            startRound(roundFromMatch(begun), id, begun.secondsLeft);
            router.replace('/play');
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.md },
  center: { textAlign: 'center' },
  count: { fontSize: 56, fontWeight: '900' },
  card: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.md },
  playerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  playerName: { fontSize: 19, fontWeight: '700', flexShrink: 1 },
  playerState: { fontSize: 16, fontWeight: '600' },
});
