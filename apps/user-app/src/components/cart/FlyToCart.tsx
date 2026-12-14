import React, { useEffect, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assetUrl } from '../../config';
import { useCart } from '../../context/CartContext';
import { nativeDriver, useReducedMotion } from '../Motion';

// Where the last tap landed, so the picture can start from the Add button that was pressed.
const touch = { x: 0, y: 0 };
export function rememberTouch(e: GestureResponderEvent) {
  touch.x = e.nativeEvent.pageX;
  touch.y = e.nativeEvent.pageY;
  return false; // only watch: the tap still goes to whatever was pressed
}

const SIZE = 48;

/** A small product picture that travels to the Cart tab when something is added. */
export function FlyToCart() {
  const { lastAdded } = useCart();
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const [flight, setFlight] = useState<{ at: number; x: number; y: number; uri: string } | null>(null);

  const [seen, setSeen] = useState(0);

  // Start a new flight as soon as something is added (adjusting state while rendering, not in an effect).
  if (lastAdded && lastAdded.at !== seen) {
    setSeen(lastAdded.at);
    const uri = assetUrl(lastAdded.image);
    if (uri && !still) setFlight({ at: lastAdded.at, x: touch.x, y: touch.y, uri });
  }

  useEffect(() => {
    if (!flight) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeDriver });
    anim.start(({ finished }) => { if (finished) setFlight(null); });
    return () => anim.stop();
  }, [flight, progress]);

  if (!flight) return null;
  const x = flight.x || width / 2;
  const y = flight.y || height / 2;
  // The Cart tab is the second of five.
  const endX = width * 0.3;
  const endY = height - Math.max(insets.bottom, 8) - 36;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dot, {
        opacity: progress.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [x - SIZE / 2, endX - SIZE / 2] }) },
          { translateY: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [y - SIZE / 2, y - SIZE * 1.6, endY - SIZE / 2] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
        ],
      }]}
    >
      <Image source={{ uri: flight.uri }} style={styles.image} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE, zIndex: 100 },
  image: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, borderColor: '#FFFFFF' },
});
