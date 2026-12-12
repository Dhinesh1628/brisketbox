import { Image } from 'react-native';

// The original BrisketBox logo (horns, wordmark and tagline), same artwork as the website.
// "dark" is the version for dark backgrounds (white "BOX" and tagline).
const LIGHT = require('../../assets/logo.png');
const DARK = require('../../assets/logo-dark.png');
const RATIO = 920 / 160;

export default function Logo({ width = 180, onDark = false }: { width?: number; onDark?: boolean }) {
  return (
    <Image
      source={onDark ? DARK : LIGHT}
      style={{ width, height: width / RATIO }}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel="BrisketBox - Freshness, sealed with flavour"
    />
  );
}
