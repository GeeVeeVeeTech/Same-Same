import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { RADIUS, SPACE, useTheme } from '@/theme';

import { SignClipPlayer } from './SignClipPlayer';
import { useSignClip } from './useSignClip';

interface SignPanelProps {
  /** Always shown as text, whether or not a signing clip is available. */
  caption: string;
  /** Text for the avatar to sign. The clip is generated once and cached. */
  signText?: string | null;
  /** Visual urgency for timer warnings. */
  tone?: 'normal' | 'warning' | 'critical';
  /** Called once the signing finishes, or after a short pause when there is no clip. */
  onSignEnd?: () => void;
}

/** How long a caption stays up when no clip plays, and how long to wait for one. */
const FALLBACK_DWELL_MS = 2600;
const CLIP_WAIT_MS = 7000;

/**
 * What is being signed right now: the Sign-Speak avatar clip beside its caption.
 * Without a clip (signing off, still generating, or failed) it is the caption alone.
 * Marley herself is shown separately by <Mascot>.
 */
export function SignPanel({ caption, signText, tone = 'normal', onSignEnd }: SignPanelProps) {
  const { colors, stroke } = useTheme();
  const clip = useSignClip(signText);

  const onEnd = useRef(onSignEnd);
  useEffect(() => {
    onEnd.current = onSignEnd;
  });
  useEffect(() => {
    if (!signText || clip.status === 'ready') return;
    const wait = clip.status === 'loading' ? CLIP_WAIT_MS : FALLBACK_DWELL_MS;
    const timer = setTimeout(() => onEnd.current?.(), wait);
    return () => clearTimeout(timer);
  }, [signText, clip.status]);

  const bg = tone === 'critical' ? colors.danger : tone === 'warning' ? colors.warning : colors.surface;
  const fg = tone === 'critical' ? colors.onDanger : tone === 'warning' ? colors.onWarning : colors.text;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg, borderColor: tone === 'normal' ? colors.border : fg, borderWidth: tone === 'normal' ? stroke : stroke + 2 },
      ]}>
      {clip.status === 'ready' && signText ? (
        <SignClipPlayer
          key={clip.source.uri + signText}
          uri={clip.source.uri}
          label={signText}
          width={66}
          height={88}
          onEnd={() => onEnd.current?.()}
        />
      ) : null}
      <View style={styles.words}>
        <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: fg }]}>
          {caption}
        </Text>
        {clip.status === 'loading' ? <Text style={[styles.note, { color: fg }]}>Getting the signing clip…</Text> : null}
        {clip.status === 'ready' && clip.source.placeholder ? (
          <Text style={[styles.note, { color: fg }]}>Placeholder clip (mock service)</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS, padding: SPACE.sm, minHeight: 56 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  caption: { fontSize: 18, fontWeight: '700' },
  note: { fontSize: 13 },
});
