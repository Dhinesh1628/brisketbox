import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  Linking,
  ActivityIndicator,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, X, Mail, Lock, User as UserIcon, Phone } from 'lucide-react-native';
import Logo from '../components/Logo';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VerificationCode } from '../components/VerificationCode';
import { signInWithGoogle } from '../services/googleSignIn';
import { ob, font } from '../config/onboardingTheme';
import { PAGES, SITE_URL } from '../config/support';
import { config } from '../config';
import { useKeyboardInset } from '../hooks/useKeyboardInset';

const cleanPhone = (v: string) => v.replace(/\D/g, '').slice(-10);
// Indian mobile numbers are 10 digits and start with 6, 7, 8 or 9.
const validMobile = (v: string) => /^[6-9][0-9]{9}$/.test(cleanPhone(v));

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
  const keyboard = useKeyboardInset();
  const [step, setStep] = useState<Step>(initial);
  const [codeFor, setCodeFor] = useState<'email' | 'phone'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneFocus, setPhoneFocus] = useState(false);
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);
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
    if (step === 'code') return go(codeFor === 'phone' ? (initial === 'choice' ? 'choice' : 'phone') : 'signup');
    if (step === 'phone') return go(initial === 'choice' ? 'choice' : 'login');
    if (step === 'forgot') return go('login');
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
  const openPage = (path: string) => { Linking.openURL(SITE_URL + path).catch(() => {}); };
  const legal = (
    <Text style={styles.legal}>
      By continuing you agree to our{' '}
      <Text style={styles.legalLink} onPress={() => openPage(PAGES.terms)} accessibilityRole="link">Terms of Service</Text>
      {' '}and{' '}
      <Text style={styles.legalLink} onPress={() => openPage(PAGES.privacy)} accessibilityRole="link">Privacy Policy</Text>.
    </Text>
  );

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
    if (!validMobile(phone)) return setError('Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9)');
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
      <TextInput style={styles.input} placeholderTextColor={ob.faint} selectionColor={ob.red} {...props} />
    </View>
  );
  const phoneField = (placeholder: string) => (
    <View style={[styles.inputWrap, phoneFocus && { borderColor: ob.red }]}>
      <View style={styles.cc} accessibilityLabel="Country code plus 91, India">
        <Text style={styles.ccText}>+91</Text>
      </View>
      <TextInput
        style={styles.input}
        placeholderTextColor={ob.faint}
        selectionColor={ob.red}
        value={phone}
        onChangeText={(t) => { setPhone(t.replace(/[^0-9]/g, '').slice(0, 10)); if (error) setError(''); }}
        onFocus={() => setPhoneFocus(true)}
        onBlur={() => setPhoneFocus(false)}
        placeholder={placeholder}
        keyboardType="number-pad"
        maxLength={10}
        autoComplete="tel"
        textContentType="telephoneNumber"
        accessibilityLabel="Mobile number"
      />
    </View>
  );
  const ic = (I: typeof Mail) => <I size={18} color={ob.faint} />;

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
        <View style={{ flex: 1, paddingBottom: keyboard }}>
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
                <Animated.View style={{ alignItems: 'center', opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
                  <Logo width={200} onDark />
                  <Text style={styles.tagline}>{config.tagline}</Text>
                  <Text style={styles.heroCenter} accessibilityRole="header">
                    Welcome <Text style={{ color: ob.redText }}>back!</Text>
                  </Text>
                  <Text style={styles.heroSubCenter}>Your favourite cuts are just a few steps away.</Text>
                </Animated.View>
                <View style={{ height: 28 }} />
                {otpEnabled ? (
                  <View style={{ gap: 14 }}>
                    {phoneField('Enter mobile number')}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable
                      style={({ pressed }) => [styles.primary, (!validMobile(phone) || loading) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.98 }] }]}
                      onPress={sendPhoneCode}
                      disabled={!validMobile(phone) || loading}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !validMobile(phone) || loading }}
                    >
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Continue with OTP  {'\u2192'}</Text>}
                    </Pressable>
                    {orDivider}
                    {googleButton}
                    <Pressable onPress={() => go('login')} style={styles.guestBtn} accessibilityRole="button">
                      <Text style={styles.switchLink}>Use email instead</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View>
                    <Pressable style={styles.primary} onPress={() => go('signup')} accessibilityRole="button">
                      <Text style={styles.primaryText}>Sign up</Text>
                    </Pressable>
                    <Pressable style={styles.secondary} onPress={() => go('login')} accessibilityRole="button">
                      <Text style={styles.secondaryText}>Login</Text>
                    </Pressable>
                    <View style={{ marginTop: 12 }}>{googleButton}</View>
                  </View>
                )}
                <View style={{ flex: 1, minHeight: 20 }} />
                {allowGuest && (
                  <View style={{ alignItems: 'center', marginTop: 8 }}>
                    <Text style={styles.looking}>Just looking around?</Text>
                    <Pressable style={[styles.secondary, { marginTop: 10, alignSelf: 'stretch' }]} onPress={onDone} accessibilityRole="button">
                      <Text style={styles.secondaryText}>Explore Products as Guest</Text>
                    </Pressable>
                  </View>
                )}
                <Text style={styles.footer}>
                  <Text style={styles.footerLink} onPress={() => openPage(PAGES.terms)} accessibilityRole="link">Terms of Service</Text>
                  {'   |   '}
                  <Text style={styles.footerLink} onPress={() => openPage(PAGES.privacy)} accessibilityRole="link">Privacy Policy</Text>
                </Text>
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
                    {legal}
                  </View>
                )}

                {step === 'phone' && (
                  <View style={{ gap: 14, marginTop: 24 }}>
                    {phoneField('10-digit mobile number')}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <Pressable style={[styles.primary, loading && { opacity: 0.6 }]} onPress={sendPhoneCode} disabled={loading}>
                      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Send me the code</Text>}
                    </Pressable>
                    {legal}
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
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  notice: { color: ob.ok, fontSize: 13.5, fontFamily: font.bold },
  or: { color: ob.faint, textAlign: 'center', fontSize: 13, fontFamily: font.regular },
  google: {
    minHeight: 54, borderRadius: 14, backgroundColor: '#ffffff', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  googleG: { fontSize: 20, fontFamily: font.extrabold, color: '#4285F4' },
  googleText: { fontSize: 16, fontFamily: font.bold, color: '#16181b' },
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: ob.bg, zIndex: 1000 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, height: 56 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 28, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  choice: { flex: 1, paddingTop: 24 },
  heroCenter: { color: ob.text, fontSize: 28, fontFamily: font.extrabold, lineHeight: 34, marginTop: 22, textAlign: 'center', letterSpacing: -0.3 },
  heroSubCenter: { color: ob.muted, fontSize: 16, fontFamily: font.regular, lineHeight: 24, marginTop: 8, textAlign: 'center' },
  hero: { color: ob.text, fontSize: 32, fontFamily: font.extrabold, lineHeight: 38, marginTop: 36, letterSpacing: -0.4 },
  heroSub: { color: ob.muted, fontSize: 16, fontFamily: font.regular, lineHeight: 24, marginTop: 12 },
  title: { color: ob.text, fontSize: 30, fontFamily: font.extrabold, marginTop: 12, letterSpacing: -0.3 },
  subtitle: { color: ob.muted, fontSize: 15, fontFamily: font.regular, lineHeight: 22, marginTop: 8 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ob.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: ob.border,
  },
  input: { flex: 1, color: ob.text, fontSize: 16, fontFamily: font.medium, paddingVertical: 16 },
  primary: { backgroundColor: ob.red, borderRadius: 999, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  primaryText: { color: '#ffffff', fontSize: 16, fontFamily: font.bold },
  secondary: { borderRadius: 999, paddingVertical: 15, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderWidth: 1.5, borderColor: ob.red, marginTop: 12 },
  secondaryText: { color: ob.text, fontSize: 16, fontFamily: font.semibold },
  guestBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 52, marginTop: 8 },
  guest: { color: ob.muted, fontSize: 15, fontFamily: font.semibold },
  cc: { paddingRight: 12, marginRight: 12, borderRightWidth: 1, borderRightColor: ob.border, justifyContent: 'center' },
  ccText: { color: ob.text, fontSize: 16, fontFamily: font.semibold },
  tagline: { color: ob.redText, fontSize: 12, fontFamily: font.semibold, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 10 },
  looking: { color: ob.muted, fontSize: 14, fontFamily: font.regular },
  footer: { color: ob.faint, fontSize: 12.5, fontFamily: font.regular, textAlign: 'center', marginTop: 18 },
  footerLink: { color: ob.muted, fontFamily: font.medium },
  legal: { color: ob.faint, fontSize: 12.5, fontFamily: font.regular, lineHeight: 19, textAlign: 'center', marginTop: 10 },
  legalLink: { color: ob.redText, fontFamily: font.semibold, textDecorationLine: 'underline' },
  error: { color: ob.error, fontSize: 14, fontFamily: font.medium, lineHeight: 20 },
  switch: { color: ob.muted, fontSize: 15, fontFamily: font.regular },
  switchLink: { color: ob.redText, fontFamily: font.bold },
});
