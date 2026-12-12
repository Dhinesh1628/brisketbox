import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { ob, font } from '../config/onboardingTheme';

interface Props {
  length?: number;
  sentTo: string;
  loading: boolean;
  error: string | null;
  onSubmit: (code: string) => void;
  onResend: () => void;
}

const RESEND_SECONDS = 30;

// Verification Code step: one box per digit, a single hidden field behind them so the phone can
// fill the code in from a message or paste, and a resend link that waits 30 seconds.
export const VerificationCode: React.FC<Props> = ({ length = 6, sentTo, loading, error, onSubmit, onResend }) => {
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const change = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, length);
    setCode(digits);
    if (digits.length === length) onSubmit(digits);
  };

  return (
    <View>
      <Text style={styles.sentTo}>
        We sent a {length}-digit code to <Text style={styles.sentToStrong}>{sentTo}</Text>
      </Text>

      <Pressable style={styles.boxes} onPress={() => input.current?.focus()} accessibilityLabel="Verification code">
        {Array.from({ length }).map((_, i) => {
          const active = i === code.length && !loading;
          return (
            <View key={i} style={[styles.box, code[i] && styles.boxFilled, active && styles.boxActive]}>
              <Text style={styles.digit}>{code[i] || ''}</Text>
            </View>
          );
        })}
        <TextInput
          ref={input}
          value={code}
          onChangeText={change}
          keyboardType="number-pad"
          maxLength={length}
          autoFocus
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          caretHidden
          style={styles.hidden}
        />
      </Pressable>

      {!!error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.verifyBtn, (code.length < length || loading) && { opacity: 0.55 }]}
        disabled={code.length < length || loading}
        onPress={() => onSubmit(code)}
      >
        {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.verifyText}>Verify</Text>}
      </Pressable>

      <Pressable
        disabled={wait > 0 || loading}
        onPress={() => { setWait(RESEND_SECONDS); setCode(''); onResend(); }}
        style={{ alignItems: 'center', paddingVertical: 14 }}
      >
        <Text style={[styles.resend, wait > 0 && { color: ob.faint }]}>
          {wait > 0 ? `Send the code again in ${wait}s` : 'Send the code again'}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  sentTo: { color: ob.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 22, marginBottom: 22 },
  sentToStrong: { color: ob.text, fontFamily: font.bold },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1,
    height: 58,
    borderRadius: 12,
    backgroundColor: ob.surface,
    borderWidth: 1.5,
    borderColor: ob.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFilled: { borderColor: ob.faint },
  boxActive: { borderColor: ob.red },
  digit: { color: ob.text, fontSize: 24, fontFamily: font.extrabold },
  hidden: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  error: { color: ob.error, fontFamily: font.medium, fontSize: 14, marginTop: 14 },
  verifyBtn: { marginTop: 22, backgroundColor: ob.red, borderRadius: 14, minHeight: 56, justifyContent: 'center', alignItems: 'center' },
  verifyText: { color: '#ffffff', fontSize: 17, fontFamily: font.bold },
  resend: { color: ob.redText, fontSize: 15, fontFamily: font.semibold },
});
