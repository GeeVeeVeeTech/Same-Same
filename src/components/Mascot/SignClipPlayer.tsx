import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, StyleSheet } from 'react-native';

interface SignClipPlayerProps {
  uri: string;
  width: number;
  height: number;
  label: string;
  onEnd?: () => void;
}

/** Plays one silent signing clip. Tap to watch it again. */
export function SignClipPlayer({ uri, width, height, label, onEnd }: SignClipPlayerProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = false;
    p.play();
  });
  useEventListener(player, 'playToEnd', () => onEnd?.());

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Signing video: ${label}. Double tap to replay.`}
      onPress={() => player.replay()}
      style={[styles.frame, { width, height }]}>
      <VideoView player={player} nativeControls={false} contentFit="cover" style={{ width, height }} pointerEvents="none" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
});
