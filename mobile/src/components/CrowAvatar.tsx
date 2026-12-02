// ─────────────────────────────────────────────────────────────────
// CrowAvatar — Peri's guide character.
//   Real app-icon artwork (assets/images/icon.png), cropped to just the
//   head/body/compass (legs + ground line dropped — too fine-detailed to
//   read at this component's small sizes, and a full standing pose reads
//   oddly as a head-and-shoulders chat avatar) and keyed to a transparent
//   background. Colors are the logo's own fixed indigo illustration,
//   unchanged across themes — only the circle behind it is themed, same
//   as the hand-drawn silhouette this replaced. Exception: on a dark
//   circle (checked by the circle's own color, not a hardcoded theme
//   name — see isDarkBackground below), the dark-on-dark bird read too
//   low-contrast, so a lightened variant (peri-bird-light.png, same
//   illustration blended 42% toward white, generated from the same
//   source) is used there instead.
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

// Standard sRGB relative-luminance weights (ITU-R BT.601), 0 (black) to
// 255 (white). Checking the circle's own background color rather than
// theme name/key means this keeps working correctly if a theme's colors
// change or a new dark theme is added, with no call site to update.
function isDarkBackground(hexColor: string): boolean {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 128;
}

export default function CrowAvatar({ theme, size = 44 }: CrowAvatarProps) {
  // 0.82 -> 0.72: 0.82 left only ~4px of margin (at 3x density) between
  // the tail tip/compass and the circle's edge — mathematically inside,
  // but visually read as touching or clipped. 0.72 gives clear, visible
  // breathing room on every side instead of a razor-thin margin.
  const imageWidth = size * 0.72;
  const imageHeight = imageWidth / BIRD_ASPECT_RATIO;
  const source = isDarkBackground(theme.accentMuted)
    ? require('../../assets/images/peri-bird-light.png')
    : require('../../assets/images/peri-bird.png');

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.accentMuted },
      ]}
    >
      <Image
        source={source}
        style={{ width: imageWidth, height: imageHeight }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
