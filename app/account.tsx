import * as AppleAuthentication from 'expo-apple-authentication';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { appleNativeAvailable, useAuth, type SignInResult } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { Body, Heading, Screen } from '@/components/Screen';
import { Text, TextInput } from '@/components/Text';
import { confirm } from '@/confirm';
import { HINTS_PER_SCORED_DAILY } from '@/game';
import { RADIUS, SPACE, TOUCH, useTheme } from '@/theme';

/**
 * Sign in, and manage the account once signed in.
 *
 * Signing in is optional. The game plays the same without it; an account is
 * for the leaderboard, hints and saved progress.
 */
export default function AccountScreen() {
  const router = useRouter();
  const auth = useAuth();
  const { colors, dark, stroke } = useTheme();
  const [focused, setFocused] = useState(false);
  const focus = focused ? colors.focus : null;
  const [appleNative, setAppleNative] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    let alive = true;
    void appleNativeAvailable().then((available) => alive && setAppleNative(available));
    return () => {
      alive = false;
    };
  }, []);

  // Show the saved name in the field when the profile arrives.
  const savedName = auth.profile?.displayName ?? '';
  useEffect(() => {
    const timer = setTimeout(() => setName(savedName), 0);
    return () => clearTimeout(timer);
  }, [savedName]);

  const run = async (action: () => Promise<SignInResult>) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      if (!result.ok && !result.cancelled) setMessage(result.message);
    } catch (error) {
      setMessage(String((error as Error)?.message ?? error));
    } finally {
      setBusy(false);
    }
  };

  /** For actions that return an error message, or null on success. */
  const save = async (action: () => Promise<string | null>, done?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage((await action()) ?? done ?? null);
    } finally {
      setBusy(false);
    }
  };

  if (auth.status === 'unconfigured') {
    return (
      <Screen>
        <Heading>Account</Heading>
        <Body>Sign-in is not set up in this build. You can still play; the leaderboard, hints and saved progress are unavailable.</Body>
      </Screen>
    );
  }

  if (auth.status === 'loading') {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel="Loading your account" color={colors.text} />
      </Screen>
    );
  }

  if (auth.status === 'signed-out') {
    return (
      <Screen>
        <View style={styles.section}>
          <Heading>Sign in</Heading>
          <Body>
            Signing in is optional. You can play without an account. An account is for the leaderboard, hints and saved
            progress.
          </Body>
        </View>
        {appleNative ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={
              dark
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={RADIUS}
            style={styles.appleButton}
            onPress={() => !busy && void run(() => auth.signInWithApple(true))}
          />
        ) : null}
        <BoneStack>
          {appleNative ? null : (
            <Button label="Sign in with Apple" disabled={busy} onPress={() => void run(() => auth.signInWithApple(false))} />
          )}
          <Button label="Sign in with Google" variant="secondary" disabled={busy} onPress={() => void run(auth.signInWithGoogle)} />
        </BoneStack>
        {busy ? <ActivityIndicator accessibilityLabel="Signing in" color={colors.text} /> : null}
        {message ? (
          <Text accessibilityRole="alert" style={[styles.message, { color: colors.text }]}>{message}</Text>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.section}>
        <Heading>Your account</Heading>
        {auth.email ? <Body muted>Signed in as {auth.email}</Body> : <Body muted>Signed in</Body>}
        {auth.profileError ? <Body accessibilityRole="alert">{auth.profileError}</Body> : null}
      </View>

      {auth.profile ? (
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Display name</Text>
          <Body muted>Shown on the leaderboard.</Body>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={40}
            autoCapitalize="words"
            autoCorrect={false}
            accessibilityLabel="Display name"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={colors.focus ?? undefined}
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.surface, borderColor: focus ?? colors.border, borderWidth: stroke },
              focus ? { outlineColor: focus } : null,
            ]}
          />
          <Button
            label="Save name"
            disabled={busy || name.trim() === '' || name.trim() === auth.profile.displayName}
            onPress={() => void save(() => auth.updateDisplayName(name), 'Name saved.')}
          />
          <Body muted>
            Hints: {auth.profile.hintBalance}. A hint fills in an answer in a classic round. You earn {HINTS_PER_SCORED_DAILY} for each
            scored Daily Letter.
          </Body>
          <Button label="Get hints" variant="secondary" onPress={() => router.push('/hints')} />
        </View>
      ) : null}

      {message ? (
        <Text accessibilityRole="alert" style={[styles.message, { color: colors.text }]}>{message}</Text>
      ) : null}

      <BoneStack>
        <Button label="Sign out" variant="secondary" disabled={busy} onPress={() => void save(async () => (await auth.signOut(), null))} />
        <Button
          label="Delete account"
          variant="danger"
          disabled={busy}
          hint="Permanently deletes your account, profile and scores"
          onPress={() =>
            confirm(
              'Delete your account?',
              'This permanently deletes your account, your profile and your scores. It cannot be undone.',
              'Delete account',
              () => void save(auth.deleteAccount),
            )
          }
        />
      </BoneStack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.sm },
  appleButton: { width: '100%', height: TOUCH + 8 },
  label: { fontSize: 18, fontWeight: '700' },
  input: { minHeight: TOUCH, borderRadius: RADIUS, paddingHorizontal: SPACE.md, fontSize: 18 },
  message: { fontSize: 18, lineHeight: 26 },
});
