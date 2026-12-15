import React from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { BoxScene } from '../intro/BoxScene';
import { Canvas } from '../intro/r3f';

// The real 3D box for the third welcome screen. It is loaded only when that screen is reached,
// and the screen drops it (and draws the flat version) if it is slow to start or throws.
export default function ColdChainScene({ width, height, onReady }: { width: number; height: number; onReady: () => void }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas
        shadows
        camera={{ fov: 32, near: 0.1, far: 40, position: [0.8, 2, 8.4] }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}
        style={{ width, height }}
      >
        <BoxScene aspect={width / height} onReady={onReady} hold />
      </Canvas>
    </View>
  );
}
