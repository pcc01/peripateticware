// ─────────────────────────────────────────────────────────────────
// CrowAvatar — Peri's guide character.
//   Real app-icon artwork (assets/images/icon.png), cropped to just the
//   head/body/compass (legs + ground line dropped — too fine-detailed to
//   read at this component's small sizes, and a full standing pose reads
//   oddly as a head-and-shoulders chat avatar) and keyed to a transparent
//   background. Colors are the logo's own fixed indigo illustration,
//   unchanged across themes — only the circle behind it is themed, same
//   as the hand-drawn silhouette this replaced.
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import type { Theme } from '@/src/theme/tokens';

interface CrowAvatarProps {
  theme: Theme;
  size?: number;
}

// peri-bird.png's native aspect ratio (396x240) — wider than tall
// (side-profile bird + trailing wedge tail). BUG this constant's own
// comment used to get wrong: sizing by height and deriving width from a
// >1 ratio makes the width the LARGER dimension, which then overflows the
// circle's own diameter — under this View's overflow:hidden, that clips
// the beak and tail tips instead of fitting the bird inside. Has to size
// by whichever dimension the ratio makes larger (width, here) so neither
// dimension ever exceeds the circle.
const BIRD_ASPECT_RATIO = 396 / 240;

export default function CrowAvatar({ theme, size = 44 }: CrowAvatarProps) {
  // 0.82: matches the previous hand-drawn silhouette's fill of its circle
  // (it ran nearly edge-to-edge, not centered with heavy padding).
  const imageWidth = size * 0.82;
  const imageHeight = imageWidth / BIRD_ASPECT_RATIO;

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.accentMuted },
      ]}
    >
      <Image
        source={require('../../assets/images/peri-bird.png')}
        style={{ width: imageWidth, height: imageHeight }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
