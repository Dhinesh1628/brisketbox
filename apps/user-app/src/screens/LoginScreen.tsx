import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Mail, Lock, ShieldCheck, ArrowRight, X, User as UserIcon, Phone } from 'lucide-react-native';
import { theme } from '../theme';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface LoginScreenProps {
  onClose: () => void;
  onSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onClose, onSuccess }) => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setError(null);
    setNotice(null);
    if (next === 'signup') {
      // Ask the server whether it wants an emailed code, so the form shows the right steps.
      api.getEmailConfig().then((c) => setNeedsCode(!!c?.verificationRequired && !!c?.emailSending)).catch(() => setNeedsCode(false));
    }
  };

  const handleSignIn = async () => {
    if (!identifier.trim() || !password) {
      setError('Please provide your email/phone and password');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await login(identifier.trim(), password);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.sendEmailCode(email.trim().toLowerCase());
      setCodeSent(true);
      setNotice(res?.message || 'We emailed you a 6-digit code.');
    } catch (err: any) {
      setError(err.message || 'Could not send the code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter your name and a valid email address');
      return;
    }
    if (password.length < 6) {
      setError('Your password must be at least 6 characters');
      return;
    }
    if (needsCode && !/^\d{6}$/.test(code.trim())) {
      setError('Please enter the 6-digit code we emailed you');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim() || undefined,
        emailCode: needsCode ? code.trim() : undefined,
      });
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Could not create your account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const field = (label: string, icon: React.ReactNode, props: React.ComponentProps<typeof TextInput>) => (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrapper}>
        {icon}
        <TextInput style={styles.input} placeholderTextColor={theme.colors.textMuted} {...props} />
      </View>
    </View>
  );

  const signup = mode === 'signup';
  const icon = (I: typeof Mail) => <I size={16} color={theme.colors.textMuted} />;

  return (
    <View style={styles.overlay}>
      <View style={[styles.sheet, { maxHeight: '92%' }]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>
              Brisket<Text style={styles.brandAccent}>Box</Text>
            </Text>
            <Text style={styles.subtext}>{signup ? 'Create an account to order' : 'Sign in to order and track your deliveries'}</Text>
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} color={theme.colors.textMuted} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          {notice && !error && (
            <View style={[styles.errorBox, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
              <Text style={[styles.errorText, { color: '#15803d' }]}>{notice}</Text>
            </View>
          )}

          <View style={styles.form}>
            {signup ? (
              <>
                {field('Full name', icon(UserIcon), { value: name, onChangeText: setName, placeholder: 'Your name', autoCapitalize: 'words' })}
                {field('Email address', icon(Mail), { value: email, onChangeText: setEmail, placeholder: 'name@example.com', autoCapitalize: 'none', keyboardType: 'email-address' })}
                {field('Mobile (optional)', icon(Phone), { value: phone, onChangeText: setPhone, placeholder: '9876543210', keyboardType: 'phone-pad' })}
                {field('Password', icon(Lock), { value: password, onChangeText: setPassword, placeholder: 'At least 6 characters', secureTextEntry: true })}
                {needsCode && (
                  <>
                    <Pressable style={styles.secondaryBtn} onPress={handleSendCode} disabled={loading}>
                      <Text style={styles.secondaryBtnText}>{codeSent ? 'Send the code again' : 'Email me a verification code'}</Text>
                    </Pressable>
                    {codeSent && field('6-digit code', icon(ShieldCheck), { value: code, onChangeText: setCode, placeholder: '123456', keyboardType: 'number-pad', maxLength: 6 })}
                  </>
                )}
              </>
            ) : (
              <>
                {field('Email Address or Mobile', icon(Mail), { value: identifier, onChangeText: setIdentifier, placeholder: 'name@example.com or 9876543210', autoCapitalize: 'none' })}
                {field('Password', icon(Lock), { value: password, onChangeText: setPassword, placeholder: '••••••••', secureTextEntry: true })}
              </>
            )}

            <Pressable
              style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
              onPress={signup ? handleSignUp : handleSignIn}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Text style={styles.submitBtnText}>{signup ? 'Create account' : 'Continue'}</Text>
                  <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
                </>
              )}
            </Pressable>

            <Pressable onPress={() => switchMode(signup ? 'signin' : 'signup')} style={{ alignItems: 'center', paddingVertical: 6 }}>
              <Text style={styles.switchText}>
                {signup ? 'Already have an account? ' : 'New to BrisketBox? '}
                <Text style={styles.switchLink}>{signup ? 'Sign in' : 'Create an account'}</Text>
              </Text>
            </Pressable>

            <View style={styles.securityNote}>
              <ShieldCheck size={14} color="#15803d" />
              <Text style={styles.securityText}>Your details are sent over a secure connection.</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
    zIndex: 1000,
  },
  sheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    padding: theme.spacing.xl,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.lg,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: theme.typography.weightBold,
    color: theme.colors.navy,
  },
  brandAccent: {
    color: theme.colors.primary,
  },
  subtext: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: theme.colors.surfaceSubtle,
    borderRadius: theme.radius.md,
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: 10,
    borderRadius: theme.radius.md,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 12,
    color: theme.colors.danger,
    textAlign: 'center',
  },
  form: {
    gap: 14,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    height: 44,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.navy,
  },
  submitBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: theme.radius.md,
    marginTop: 6,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: theme.typography.weightBold,
  },
  demoSection: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  demoTitle: {
    fontSize: 11,
    color: theme.colors.textMuted,
    fontWeight: theme.typography.weightMedium,
    marginBottom: 8,
    textAlign: 'center',
  },
  demoButtons: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  demoBtn: {
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.radius.md,
  },
  demoBtnText: {
    fontSize: 11,
    fontWeight: theme.typography.weightSemi,
    color: theme.colors.navy,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: theme.typography.weightSemi,
  },
  switchText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
  },
  switchLink: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weightBold,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    marginTop: 8,
  },
  securityText: {
    fontSize: 10,
    color: '#15803d',
  },
});
