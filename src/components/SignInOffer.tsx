import { Modal, StyleSheet, View } from 'react-native';

import { RADIUS, SPACE, scaled, useTheme } from '@/theme';

import { BoneStack, Button } from './Button';
import { Mascot } from './Mascot';
import { Text } from './Text';

interface SignInOfferProps {
  onSignIn: () => void;
  /** Also called for Android's back button. */
  onNotNow: () => void;
}

/**
 * A pop-up over the main menu that offers sign-in to a player who is signed
 * out. It can always be turned down: the game plays the same without an account.
 */
export function SignInOffer({ onSignIn, onNotNow }: SignInOfferProps) {
  const { colors, stroke } = useTheme();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onNotNow}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
          <Mascot state="idle" size={110} />
          <Text accessibilityRole="header" font="banner" style={[styles.title, { color: colors.text }]}>
            Sign in?
          </Text>
          <Text style={[styles.body, { color: colors.text }]}>
            With an account you can play online matches, get on the Daily Letter leaderboard and keep your hints. You can play without one.
          </Text>
          <View style={styles.buttons}>
            <BoneStack>
              <Button label="Sign in" onPress={onSignIn} />
              <Button label="Not now" variant="secondary" hint="Closes this and goes to the main menu" onPress={onNotNow} />
            </BoneStack>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: SPACE.lg, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  card: { alignSelf: 'center', alignItems: 'center', width: '100%', maxWidth: scaled(480), borderRadius: RADIUS, padding: SPACE.lg, gap: SPACE.md },
  title: { fontSize: 30, textAlign: 'center' },
  body: { fontSize: 18, lineHeight: 26, textAlign: 'center' },
  buttons: { alignSelf: 'stretch' },
});
