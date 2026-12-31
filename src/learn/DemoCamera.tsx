import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { MASCOT_IMAGES } from '@/components/Mascot/mascotImages';
import { Text } from '@/components/Text';
import { RADIUS, SPACE, scaled, useTheme } from '@/theme';

/** How long the demo stays on "Connecting", and how long until the words appear. */
const CONNECT_MS = 2500;
const WORDS_MS = 1500;

interface DemoCameraProps {
  /** connect: connecting, then the red border. read: connected, then the recognized word appears. */
  show: 'connect' | 'read';
  category: string;
  letter: string;
  /** The word the demo recognizes. */
  word: string;
}

/**
 * The signing view as How to play shows it: Marley in place of the camera picture, and no connection.
 * The border, the Live badge and the words look like the real ones in AslRealtimeCapture.
 */
export function DemoCamera({ show, category, letter, word }: DemoCameraProps) {
  const { colors, stroke } = useTheme();
  // Give this a key per step, so each one starts from its own beginning.
  const [later, setLater] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLater(true), show === 'connect' ? CONNECT_MS : WORDS_MS);
    return () => clearTimeout(timer);
  }, [show]);
  const live = show === 'read' || later;
  const heard = show === 'read' && later;

  return (
    <View style={styles.view}>
      <View>
        <Text style={[styles.title, { color: colors.text }]}>{category}</Text>
        <Text style={[styles.sub, { color: colors.textOnHill }]}>Starts with {letter}</Text>
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.text }]}>
        {live ? 'Connected. Sign now.' : 'Connecting. Get ready to sign.'}
      </Text>
      <View style={[styles.frame, { backgroundColor: colors.surface, borderColor: live ? colors.danger : colors.border, borderWidth: live ? 6 : stroke }]}>
        <Image
          source={MASCOT_IMAGES.success}
          accessibilityLabel="Marley in the camera picture, with hands and face in view"
          resizeMode="contain"
          style={styles.picture}
        />
        {live ? (
          <View style={[styles.badge, { backgroundColor: colors.danger }]}>
            <Text style={[styles.badgeText, { color: colors.onDanger }]}>● Live</Text>
          </View>
        ) : null}
      </View>
      {show === 'read' ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Recognized so far: ${heard ? word : 'nothing yet'}`}
          style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Recognized so far</Text>
          <Text style={[styles.words, { color: colors.text }]}>{heard ? word : '…'}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  view: { paddingHorizontal: SPACE.md, paddingTop: SPACE.sm, gap: SPACE.sm },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 16 },
  body: { fontSize: 18, lineHeight: 26 },
  frame: { height: scaled(160), borderRadius: RADIUS, overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  badge: { position: 'absolute', top: SPACE.sm, left: SPACE.sm, borderRadius: 8, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  badgeText: { fontSize: 16, fontWeight: '800' },
  // The thick ring marks this as the part the step is about.
  box: { borderRadius: RADIUS, borderWidth: 4, padding: SPACE.sm },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  words: { fontSize: 22, fontWeight: '700', minHeight: 30 },
});
