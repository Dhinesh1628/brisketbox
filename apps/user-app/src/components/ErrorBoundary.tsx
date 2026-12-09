import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { theme } from '../theme';

interface State { failed: boolean }

// Catches a crash in any screen so the customer sees a retry instead of a blank screen.
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.log('Screen crashed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.box}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.text}>This screen hit a problem. Your cart is safe.</Text>
        <Pressable style={styles.btn} onPress={() => this.setState({ failed: false })}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10, backgroundColor: theme.colors.bg },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.navy },
  text: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center' },
  btn: { marginTop: 8, backgroundColor: theme.colors.primary, paddingHorizontal: 28, height: 46, borderRadius: 12, justifyContent: 'center' },
  btnText: { color: '#ffffff', fontWeight: '800' },
});
