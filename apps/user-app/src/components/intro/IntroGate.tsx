import React, { Suspense } from 'react';
import { StyleSheet, View } from 'react-native';
import { SCENE_COLOR } from './colors';

// The opening and the 3D libraries behind it load only when it is about to play. If any of that fails,
// the app simply carries on without the opening.
const LaunchIntro = React.lazy(() => import('./LaunchIntro'));

class Guard extends React.Component<{ skip: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.skip(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function IntroGate({ onHandoff, onDone }: { onHandoff: () => void; onDone: () => void }) {
  const skip = () => { onHandoff(); onDone(); };
  return (
    <Guard skip={skip}>
      <Suspense fallback={<View style={[StyleSheet.absoluteFill, { backgroundColor: SCENE_COLOR, zIndex: 50 }]} />}>
        <LaunchIntro onHandoff={onHandoff} onDone={onDone} />
      </Suspense>
    </Guard>
  );
}
