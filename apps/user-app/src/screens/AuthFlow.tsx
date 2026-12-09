import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, X, Mail, Lock, User as UserIcon, Phone } from 'lucide-react-native';
import { theme } from '../theme';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VerificationCode } from '../components/VerificationCode';
import { signInWithGoogle } from '../services/googleSignIn';

type Step = 'choice' | 'login' | 'signup' | 'phone' | 'code' | 'forgot' | 'reset';

interface Props {
  initial?: 'choice' | 'login' | 'signup';
  /** Called when the person signs in, or leaves (X / continue as guest). */
  onDone: () => void;
  /** Shows "Continue as guest" on the first screen. */
  allowGuest?: boolean;
}

const EMAIL = /^\S+@\S+\.\S+$/;

export const AuthFlow: React.FC<Props> = ({ initial = 'choice', onDone, allowGuest = false }) => {
  const { login, register, loginWithOtp, loginWithGoogle } = useAuth();
  const [step, setStep] = useState<Step>(initial);
  const [codeFor, setCodeFor] = useState<'email' | 'phone'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // What the server currently allows. Both default to off until it answers.
  const [emailCodeNeeded, setEmailCodeNeeded] = useState(false);
  const [otpEnabled, setOtpEnabled] = useState(false);
  useEffect(() => {
    api.getEmailConfig().then((c) => setEmailCodeNeeded(!!c?.verificationRequired && !!c?.emailSending)).catch(() => {});
    api.getOtpConfig().then((c) => setOtpEnabled(!!c?.enabled)).catch(() => {});
  }, []);

  const go = (next: Step) => { setError(null); setNotice(null); setStep(next); };
  const back = () => {
    if (step === 'code') return go(codeFor === 'phone' ? 'phone' : 'signup');
    if (step === 'phone' || step === 'forgot') return go('login');
    if (step === 'reset') return go('forgot');
    if (initial === 'choice' || step === 'choice') return go('choice');
    onDone();
  };

  const run = async (job: () => Promise<void>, fallback: string) => {
    setLoading(true);
    setError(null);
    try {
      await job();
    } catch (e: any) {
      setError(e?.message || fallback);
    } finally {
      setLoading(false);
    }
  };

  const doLogin = () => {
    if (!identifier.trim() || !password) return setError('Enter your email or mobile number and your password');
    run(async () => { await login(identifier.trim(), password); onDone(); }, 'Could not sign in. Please check your details.');
  };

  const sendResetCode = () => {
    if (!identifier.trim()) return setError('Enter your registered email or 10-digit mobile number');
    run(async () => {
      await api.requestPasswordReset(identifier.trim());
      setStep('reset');
    }, 'Could not send a reset code. Please try again.');
  };

  const doReset = () => {
    if (resetCode.trim().length < 6) return setError('Enter the 6-digit code we sent you');
    if (newPassword.length < 6) return setError('Your new password must be at least 6 characters');
    run(async () => {
      await api.resetPassword(identifier.trim(), resetCode.trim(), newPassword);
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setNotice('Password changed. Sign in with your new password.');
      setStep('login');
    }, 'Could not change the password. Please try again.');
  };

  const doGoogle = () =>
    run(async () => {
      const idToken = await signInWithGoogle();
      await loginWithGoogle(idToken);
      onDone();
    }, 'Google sign-in did not work. Please try again.');

  const googleButton = (
    <Pressable style={[styles.google, loading && { opacity: 0.6 }]} onPress={doGoogle} disabled={loading}>
      <Text style={styles.googleG}>G</Text>
      <Text style={styles.googleText}>Continue with Google</Text>
    </Pressable>
  );
  const orDivider = <Text style={styles.or}>or</Text>;

  const sendEmailCode = () =>
    run(async () => {
      await api.sendEmailCode(email.trim().toLowerCase());
      setCodeFor('email');
      setStep('code');
    }, 'Could not send the code. Please try again.');

  const submitSignup = () => {
    if (name.trim().length < 2) return setError('Please enter your name');
    if (!EMAIL.test(email.trim())) return setError('Please enter a valid email address');
    if (password.length < 6) return setError('Your password must be at least 6 characters');
    if (emailCodeNeeded) return sendEmailCode();
    run(async () => {
      await register({ name: name.trim(), email: email.trim().toLowerCase(), password, phone: phone.trim() || undefined });
      onDone();
    }, 'Could not create your account. Please try again.');
  };

  const sendPhoneCode = () => {
    if (!/^[0-9]{10}$/.test(phone.replace(/\D/g, '').slice(-10))) return setError('Enter your 10-digit mobile number');
    run(async () => {
      await api.sendOtp(phone.replace(/\D/g, '').slice(-10));
      setCodeFor('phone');
      setStep('code');
    }, 'Could not send the code. Please try again.');
  };

  const verify = (code: string) =>
    run(async () => {
      if (codeFor === 'phone') {
        await loginWithOtp(phone.replace(/\D/g, '').slice(-10), code);
      } else {
        await register({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          phone: phone.trim() || undefined,
          emailCode: code,
        });
      }
      onDone();
    }, 'That code did not work. Please try again.');

  const resend = () => (codeFor === 'phone' ? sendPhoneCode() : sendEmailCode());

  const field = (icon: React.ReactNode, props: React.ComponentProps<typeof TextInput>) => (
    <View style={styles.inputWrap}>
      {icon}
      <TextInput style={styles.input} placeholderTextColor="#64748b" selectionColor={theme.colors.primary} {...props} />
    </View>
  );
  const ic = (I: typeof Mail) => <I size={18} color="#94a3b8" />;

  const titles: Record<Step, [string, string]> = {
    choice: ['', ''],
    login: ['Welcome back', 'Login to order, pay and track your deliveries.'],
    signup: ['Create your account', 'It takes a minute. Then you can order from partner butcher shops near you.'],
    phone: ['Login with your mobile', 'We will text you a code to confirm it is you.'],
    code: ['Verification code', ''],
    forgot: ['Forgot your password?', 'We will send a 6-digit code to your registered email or mobile.'],
    reset: ['Choose a new password', 'Enter the code we sent and your new password.'],
  };

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.topBar}>
            {step !== 'choice' ? (
              <Pressable onPress={back} style={styles.round} accessibilityLabel="Back" hitSlop={8}>
                <ArrowLeft size={20} color="#ffffff" />
              </Pressable>
            ) : (
              <View style={{ width: 40 }} />
            )}
            {step === 'choice' && !allowGuest && (
              <Pressable onPress={onDone} style={styles.round} accessibilityLabel="Close" hitSlop={8}>
                <X size={20} color="#ffffff" />
              </Pressable>
            )}
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {step === 'choice' ? (
              <View style={styles.choice}>
                <Text style={styles.brand}>
                  Brisket<Text style={{ color: theme.colors.primary }}>Box</Text>
                </Text>
                <Text style={styles.hero}>Fresh meat, fish and eggs at your door.</Text>
                <Text style={styles.heroSub}>Create an account or login to order, pay and track your delivery.</Text>
                <View style={{ flex: 1 }} />
                <Pressable style={styles.primary} onPress={() => go('signup')}>
                  <Text style={styles.primaryText}>Sign up</Text>
                </Pressable>
                <Pressable style={styles.secondary} onPress={() => go('login')}>
                  <Text style={styles.secondaryText}>Login</Text>
                </Pressable>
                {allowGuest && (
                  <Pressable onPress={onDone} style={{ alignItems: 'center', paddingVertical: 16 }}>
                    <Text style={styles.guest}>Continue as guest</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View>
                <Text style={styles.title}>{titles[step][0]}</Text>
                {step !== 'code' && <Text style={styles.subtitle}>{titles[step][1]}</Text>}

                {step === 'login' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {field(ic(Mail), { value: identifier, onChangeText: setIdentifier, placeholder: 'Email or mobile number', autoCapitalize: 'none', keyboardType: 'email-address' })}
                    {field(ic(Lock), { value: password, onChangeText: setPassword, placeholder: 'Password', secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'current-password' })}
                    {!!notice && <Text style={styles.notice}>{notice}</Text>}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable onPress={() => go('forgot')} style={{ alignSelf: 'flex-end' }}>
                      <Text style={styles.switchLink}>Forgot password?</Text>
                    </Pressable>
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={doLogin} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Login</Text>}
                    </Pressable>
                    {orDivider}
                    {googleButton}
                    {otpEnabled && (
                      <Pressable style={styles.secondary} onPress={() => go('phone')}>
                        <Text style={styles.secondaryText}>Use my mobile number instead</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => go('signup')} style={{ alignItems: 'center', paddingVertical: 8 }}>
                      <Text style={styles.switch}>New here? <Text style={styles.switchLink}>Sign up</Text></Text>
                    </Pressable>
                  </View>
                )}

                {step === 'signup' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {field(ic(UserIcon), { value: name, onChangeText: setName, placeholder: 'Full name', autoCapitalize: 'words' })}
                    {field(ic(Mail), { value: email, onChangeText: setEmail, placeholder: 'Email address', autoCapitalize: 'none', keyboardType: 'email-address' })}
                    {field(ic(Phone), { value: phone, onChangeText: setPhone, placeholder: 'Mobile number (optional)', keyboardType: 'phone-pad' })}
                    {field(ic(Lock), { value: password, onChangeText: setPassword, placeholder: 'Password (at least 6 characters)', secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'new-password' })}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={submitSignup} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>{emailCodeNeeded ? 'Send me the code' : 'Create account'}</Text>}
                    </Pressable>
                    {orDivider}
                    {googleButton}
                    <Pressable onPress={() => go('login')} style={{ alignItems: 'center', paddingVertical: 8 }}>
                      <Text style={styles.switch}>Already have an account? <Text style={styles.switchLink}>Login</Text></Text>
                    </Pressable>
                  </View>
                )}

                {step === 'phone' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {field(ic(Phone), { value: phone, onChangeText: setPhone, placeholder: '10-digit mobile number', keyboardType: 'phone-pad', maxLength: 14 })}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={sendPhoneCode} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Send me the code</Text>}
                    </Pressable>
                  </View>
                )}

                {step === 'forgot' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {field(ic(Mail), { value: identifier, onChangeText: setIdentifier, placeholder: 'Email or mobile number', autoCapitalize: 'none', keyboardType: 'email-address' })}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={sendResetCode} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Send me the code</Text>}
                    </Pressable>
                  </View>
                )}

                {step === 'reset' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {field(ic(Lock), { value: resetCode, onChangeText: setResetCode, placeholder: '6-digit code', keyboardType: 'number-pad', maxLength: 6 })}
                    {field(ic(Lock), { value: newPassword, onChangeText: setNewPassword, placeholder: 'New password (at least 6 characters)', secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'new-password' })}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={doReset} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Change password</Text>}
                    </Pressable>
                    <Pressable onPress={sendResetCode} style={{ alignItems: 'center', paddingVertical: 8 }} disabled={loading}>
                      <Text style={styles.switchLink}>Send the code again</Text>
                    </Pressable>
                  </View>
                )}

                {step === 'code' && (
                  <View style={{ marginTop: 14 }}>
                    <VerificationCode
                      sentTo={codeFor === 'phone' ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : email.trim().toLowerCase()}
                      loading={loading}
                      error={error}
                      onSubmit={verify}
                      onResend={resend}
                    />
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  notice: { color: '#34d399', fontSize: 13, fontWeight: '700' },
  or: { color: '#64748b', textAlign: 'center', fontSize: 13 },
  google: {
    height: 52, borderRadius: 14, backgroundColor: '#ffffff', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  googleG: { fontSize: 20, fontWeight: '900', color: '#4285F4' },
  googleText: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#0b1220', zIndex: 1000 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, height: 56 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 28 },
  choice: { flex: 1, paddingTop: 24 },
  brand: { color: '#ffffff', fontSize: 26, fontWeight: '800' },
  hero: { color: '#ffffff', fontSize: 34, fontWeight: '800', lineHeight: 40, marginTop: 40 },
  heroSub: { color: '#94a3b8', fontSize: 16, lineHeight: 24, marginTop: 14 },
  title: { color: '#ffffff', fontSize: 30, fontWeight: '800', marginTop: 12 },
  subtitle: { color: '#94a3b8', fontSize: 15, lineHeight: 22, marginTop: 8 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1e293b',
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  input: { flex: 1, color: '#ffffff', fontSize: 16, paddingVertical: 16 },
  primary: { backgroundColor: theme.colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  primaryText: { color: '#ffffff', fontSize: 17, fontWeight: '700' },
  secondary: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', borderWidth: 1.5, borderColor: '#475569', marginTop: 12 },
  secondaryText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  guest: { color: '#94a3b8', fontSize: 15, fontWeight: '600' },
  error: { color: '#fca5a5', fontSize: 14, lineHeight: 20 },
  switch: { color: '#94a3b8', fontSize: 15 },
  switchLink: { color: '#f87171', fontWeight: '700' },
});
