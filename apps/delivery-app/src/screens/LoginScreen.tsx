import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { theme } from '../theme';
import { useRider } from '../context/RiderContext';

export const LoginScreen: React.FC = () => {
  const { login } = useRider();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    if (!id.trim() || !password) {
      setError('Enter your email or mobile number, and your password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(id.trim(), password);
    } catch (err: any) {
      setError(err.message || 'Could not sign in.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Text style={styles.title}>BrisketBox Fleet</Text>
      <Text style={styles.sub}>Sign in with your approved rider account.</Text>
      <TextInput
        style={styles.input}
        value={id}
        onChangeText={setId}
        placeholder="Email or mobile number"
        placeholderTextColor={theme.colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
      />
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={theme.colors.textMuted}
        secureTextEntry
        autoComplete="password"
        onSubmitEditing={submit}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <Pressable style={[styles.button, busy && styles.buttonBusy]} onPress={submit} disabled={busy}>
        {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Sign in</Text>}
      </Pressable>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: theme.colors.bg },
  title: { fontSize: 24, fontWeight: theme.typography.weightBold, color: '#ffffff' },
  sub: { fontSize: 14, color: theme.colors.textMuted, marginBottom: 8 },
  input: {
    backgroundColor: theme.colors.fleetCard,
    borderWidth: 1,
    borderColor: theme.colors.fleetBorder,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    color: '#ffffff',
  },
  error: { color: '#fca5a5', fontSize: 13 },
  button: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonBusy: { opacity: 0.6 },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: theme.typography.weightBold },
});
