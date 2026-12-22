import React, { useEffect, useLayoutEffect, useState, useRef, useCallback, useMemo } from 'react';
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
  BackHandler,
  Keyboard,
  Platform,
  PanResponder,
  type ScrollViewInstance,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  ArrowLeft,
  X,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react-native';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VerificationCode } from '../components/VerificationCode';
import { signInWithGoogle } from '../services/googleSignIn';
import { ob, font } from '../config/onboardingTheme';
import { PAGES, SITE_URL } from '../config/support';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { SealedStamp } from '../components/SealedStamp';
import { haptics } from '../hooks/useHaptics';
import { IntroContext, Reveal, NAV_MS, easeOut, nativeDriver, useReducedMotion } from '../components/Motion';

const cleanPhone = (v: string) => v.replace(/\D/g, '').slice(-10);
const validMobile = (v: string) => /^[6-9][0-9]{9}$/.test(cleanPhone(v));
const EMAIL = /^\S+@\S+\.\S+$/;

type Step = 'choice' | 'login' | 'signup' | 'phone' | 'code' | 'forgot' | 'reset';
type LoadingKind = 'form' | 'google' | null;

// The sign-in entrance plays once each time the app is started; after that the form is simply there.
let introPlayed = false;

interface Props {
  initial?: 'choice' | 'login' | 'signup';
  /** Called when the person signs in, or leaves (X / continue as guest). */
  onDone: () => void;
  /** Shows "Continue as guest" on the first screen. */
  allowGuest?: boolean;
  /** 0 = off screen, 1 = open. Pass one to move the screen underneath along with this one. */
  presence?: Animated.Value;
}

export const AuthFlow: React.FC<Props> = ({ initial = 'choice', onDone, allowGuest = false, presence: shared }) => {
  const { login, register, loginWithOtp, loginWithGoogle } = useAuth();
  const keyboard = useKeyboardInset();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const heroHeight = Math.round((Math.min(windowWidth, ob.maxWidth) * 790) / 1170);
  const [step, setStep] = useState<Step>(initial);
  const [codeFor, setCodeFor] = useState<'email' | 'phone'>('email');
  const [loadingKind, setLoadingKind] = useState<LoadingKind>(null);
  const loading = loadingKind !== null;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [emailCodeNeeded, setEmailCodeNeeded] = useState(false);
  const [otpEnabled, setOtpEnabled] = useState(false);
  useEffect(() => {
    api.getEmailConfig().then((c) => setEmailCodeNeeded(!!c?.verificationRequired && !!c?.emailSending)).catch(() => {});
    api.getOtpConfig().then((c) => setOtpEnabled(!!c?.enabled)).catch(() => {});
  }, []);

  const still = useReducedMotion();
  // The first-launch sign-in is already in place; opened over the app, it slides in from the right.
  const [presence] = useState(() => shared ?? new Animated.Value(allowGuest ? 1 : 0));
  const [stepAnim] = useState(() => new Animated.Value(1));
  const [navigated, setNavigated] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const [direction, setDirection] = useState(1);
  const prevStepRef = useRef(step);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [introSeen] = useState(() => introPlayed);
  useEffect(() => { introPlayed = true; }, []);
  const [shake] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [sealed, setSealed] = useState(false);
  const [swipes, setSwipes] = useState(0);

  /** Shows an error, with a short side-to-side shake and a vibration. */
  const fail = useCallback((message: string) => {
    setError(message);
    haptics.error();
    if (still) return;
    shake.setValue(0);
    Animated.sequence(
      [9, -8, 6, -4, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 55, useNativeDriver: nativeDriver }))
    ).start();
  }, [still, shake]);

  useEffect(() => {
    if (still) { presence.setValue(1); return; }
    const anim = Animated.timing(presence, { toValue: 1, duration: NAV_MS, easing: easeOut, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [presence, still]);

  /** Slides the screen away, then tells the app to remove it. */
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    Keyboard.dismiss();
    if (still) { presence.setValue(0); onDone(); return; }
    setClosing(true);
    Animated.timing(presence, { toValue: 0, duration: NAV_MS, easing: easeOut, useNativeDriver: nativeDriver }).start(() => onDone());
  }, [presence, still, onDone]);

  /** After a successful sign-in: stamp the seal, then slide away. */
  const succeed = useCallback(() => {
    Keyboard.dismiss();
    haptics.paymentSuccess();
    if (still) close();
    else setSealed(true);
  }, [still, close]);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);
  useEffect(() => {
    if (!sealed) return;
    const timer = setTimeout(() => closeRef.current(), 950);
    return () => clearTimeout(timer);
  }, [sealed]);

  // Between sign-in steps: the new form comes from the right going forward, from the left going back.
  // A layout effect, so the new form is never painted in place before it starts moving.
  useLayoutEffect(() => {
    if (prevStepRef.current === step) return;
    prevStepRef.current = step;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (still) { stepAnim.setValue(1); return; }
    stepAnim.setValue(0);
    Animated.timing(stepAnim, { toValue: 1, duration: NAV_MS, easing: easeOut, useNativeDriver: nativeDriver }).start();
  }, [step, still, stepAnim]);

  const clearFeedback = useCallback(() => {
    if (error) setError(null);
  }, [error]);

  const go = useCallback((next: Step, preserveNotice = false) => {
    setError(null);
    if (!preserveNotice) setNotice(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setShowNewPassword(false);
    setFocusedField(null);
    Keyboard.dismiss();
    // Back to where we came from: the first screen, or "forgot" from "reset".
    setDirection(next === initial || (next === 'forgot' && step === 'reset') ? -1 : 1);
    setNavigated(true);
    setStep(next);
  }, [initial, step]);

  const back = useCallback(() => {
    if (sealed) return;
    Keyboard.dismiss();
    if (step === 'code') return go(codeFor === 'phone' ? (initial === 'choice' ? 'choice' : 'phone') : 'signup');
    if (step === 'phone') return go(initial === 'choice' ? 'choice' : 'login');
    if (step === 'forgot') return go('login');
    if (step === 'reset') return go('forgot');
    if (step !== initial) return go(initial);
    close();
  }, [sealed, step, initial, codeFor, go, close]);

  // Android Back button and browser Back both step back the same way the arrow does.
  const backRef = useRef(back);
  useEffect(() => { backRef.current = back; }, [back]);
  const atStart = step === initial;
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (allowGuest && atStart) return false; // first launch: leave the app as usual
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, [allowGuest, atStart]);

  const trapBack = !allowGuest || !atStart;
  const atStartRef = useRef(atStart);
  useEffect(() => { atStartRef.current = atStart; }, [atStart]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !trapBack) return;
    let used = false;
    window.history.pushState({ bbAuth: true }, '');
    const onPop = () => {
      if (atStartRef.current) used = true;
      else window.history.pushState({ bbAuth: true }, '');
      backRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!used && window.history.state?.bbAuth) window.history.back();
    };
  }, [trapBack]);

  const run = useCallback(async (kind: Exclude<LoadingKind, null>, job: () => Promise<void>, fallback: string) => {
    setLoadingKind(kind);
    setError(null);
    try {
      await job();
    } catch (e: any) {
      fail(e?.message || fallback);
    } finally {
      setLoadingKind(null);
    }
  }, [fail]);

  const doLogin = useCallback(() => {
    const trimmed = identifier.trim();
    if (!trimmed) return fail('Enter your email address or 10-digit mobile number.');
    if (trimmed.includes('@') && !EMAIL.test(trimmed)) return fail('Please enter a valid email address.');
    if (!trimmed.includes('@') && !validMobile(trimmed)) return fail('Please enter a valid 10-digit mobile number or email.');
    if (!password) return fail('Enter your password to sign in.');
    run('form', async () => {
      await login(trimmed, password);
      succeed();
    }, 'Could not sign in. Please check your credentials.');
  }, [identifier, password, fail, run, login, succeed]);

  const sendResetCode = useCallback(() => {
    const trimmed = identifier.trim();
    if (!trimmed) return fail('Enter your registered email or 10-digit mobile number.');
    run('form', async () => {
      await api.requestPasswordReset(trimmed);
      setNotice('Reset instructions sent. Enter the 6-digit code below.');
      go('reset', true);
    }, 'Could not send reset instructions. Please try again.');
  }, [identifier, fail, run, go]);

  const doReset = useCallback(() => {
    if (resetCode.trim().length < 6) return fail('Enter the 6-digit verification code.');
    if (newPassword.length < 6) return fail('Your new password must be at least 6 characters.');
    if (confirmNewPassword && newPassword !== confirmNewPassword) return fail('Passwords do not match.');
    run('form', async () => {
      await api.resetPassword(identifier.trim(), resetCode.trim(), newPassword);
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice('Password updated successfully. Sign in with your new password.');
      go('login', true);
    }, 'Could not reset password. Please check the code and try again.');
  }, [identifier, resetCode, newPassword, confirmNewPassword, fail, run, go]);

  const doGoogle = useCallback(() =>
    run('google', async () => {
      const idToken = await signInWithGoogle();
      await loginWithGoogle(idToken);
      succeed();
    }, 'Google sign-in was not completed. Please try again.'), [run, loginWithGoogle, succeed]);

  const sendEmailCode = useCallback(() =>
    run('form', async () => {
      await api.sendEmailCode(email.trim().toLowerCase());
      setCodeFor('email');
      go('code');
    }, 'Could not send the verification code. Please try again.'), [email, run, go]);

  const submitSignup = useCallback(() => {
    if (name.trim().length < 2) return fail('Please enter your full name.');
    if (phone.trim() && !validMobile(phone)) return fail('Please enter a valid 10-digit Indian mobile number.');
    if (!EMAIL.test(email.trim())) return fail('Please enter a valid email address.');
    if (password.length < 6) return fail('Password must be at least 6 characters.');
    if (password !== confirmPassword) return fail('Passwords do not match.');
    if (emailCodeNeeded) return sendEmailCode();
    run('form', async () => {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim() ? cleanPhone(phone) : undefined,
      });
      succeed();
    }, 'Could not create your account. Please try again.');
  }, [name, email, password, confirmPassword, phone, emailCodeNeeded, sendEmailCode, fail, run, register, succeed]);

  const sendPhoneCode = useCallback(() => {
    if (!validMobile(phone)) return fail('Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9).');
    run('form', async () => {
      await api.sendOtp(cleanPhone(phone));
      setCodeFor('phone');
      go('code');
    }, 'Could not send the OTP code. Please try again.');
  }, [phone, fail, run, go]);

  const verify = useCallback((code: string) =>
    run('form', async () => {
      if (codeFor === 'phone') {
        await loginWithOtp(cleanPhone(phone), code);
      } else {
        await register({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          phone: phone.trim() ? cleanPhone(phone) : undefined,
          emailCode: code,
        });
      }
      succeed();
    }, 'That verification code is invalid or expired. Please try again.'), [codeFor, phone, name, email, password, run, loginWithOtp, register, succeed]);

  const resend = useCallback(() => (codeFor === 'phone' ? sendPhoneCode() : sendEmailCode()), [codeFor, sendPhoneCode, sendEmailCode]);

  const openPage = (path: string) => { Linking.openURL(SITE_URL + path).catch(() => {}); };

  const renderInput = (
    fieldKey: string,
    label: string,
    icon: React.ReactNode,
    inputProps: React.ComponentProps<typeof TextInput>,
    rightEl?: React.ReactNode
  ) => {
    const isFocused = focusedField === fieldKey;
    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <View style={[styles.inputWrap, isFocused && styles.inputWrapFocused]}>
          <View style={styles.inputIcon}>{icon}</View>
          <TextInput
            style={styles.input}
            placeholderTextColor={ob.faint}
            selectionColor={ob.red}
            onFocus={() => setFocusedField(fieldKey)}
            onBlur={() => setFocusedField((prev) => (prev === fieldKey ? null : prev))}
            {...inputProps}
          />
          {rightEl}
        </View>
      </View>
    );
  };

  const renderPhoneInput = (label = 'Mobile number', placeholder = '10-digit mobile number') => {
    const isFocused = focusedField === 'phone';
    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <View style={[styles.inputWrap, isFocused && styles.inputWrapFocused]}>
          <View style={styles.cc} accessibilityLabel="Country code plus 91, India">
            <Text style={styles.ccText}>+91</Text>
          </View>
          <TextInput
            style={styles.input}
            placeholderTextColor={ob.faint}
            selectionColor={ob.red}
            value={phone}
            onChangeText={(t) => { setPhone(t.replace(/[^0-9]/g, '').slice(0, 10)); clearFeedback(); }}
            onFocus={() => setFocusedField('phone')}
            onBlur={() => setFocusedField((prev) => (prev === 'phone' ? null : prev))}
            placeholder={placeholder}
            keyboardType="number-pad"
            maxLength={10}
            autoComplete="tel"
            textContentType="telephoneNumber"
            accessibilityLabel="Mobile number"
          />
        </View>
      </View>
    );
  };

  const googleButton = (
    <Pressable
      style={({ pressed }) => [styles.google, loading && { opacity: 0.65 }, pressed && !loading && styles.pressed]}
      onPress={doGoogle}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
    >
      {loadingKind === 'google' ? (
        <ActivityIndicator size="small" color={ob.text} />
      ) : (
        <Svg width={20} height={20} viewBox="0 0 48 48">
          <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </Svg>
      )}
      <Text style={styles.googleText}>
        {loadingKind === 'google' ? 'Connecting to Google...' : 'Continue with Google'}
      </Text>
    </Pressable>
  );

  const orDivider = (
    <View style={styles.orRow}>
      <View style={styles.orLine} />
      <Text style={styles.orText}>OR</Text>
      <View style={styles.orLine} />
    </View>
  );

  const brandBanner = (
    <View style={styles.brandFooter}>
      <ShieldCheck size={24} color={ob.red} />
      <View style={styles.brandFooterSep} />
      <Text style={styles.brandFooterText}>Freshness Sealed with Flavour.</Text>
    </View>
  );

  const legal = (
    <Text style={styles.legal}>
      By continuing you agree to our{' '}
      <Text style={styles.legalLink} onPress={() => openPage(PAGES.terms)} accessibilityRole="link">Terms of Service</Text>
      {' '}and{' '}
      <Text style={styles.legalLink} onPress={() => openPage(PAGES.privacy)} accessibilityRole="link">Privacy Policy</Text>.
    </Text>
  );

  const feedbackBanners = (
    <>
      {!!notice && (
        <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
          <CheckCircle2 size={16} color={ob.ok} />
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
      {!!error && (
        <Pressable style={styles.errorBanner} onPress={() => setError(null)} accessibilityRole="button" accessibilityLabel="Dismiss error" accessibilityLiveRegion="polite">
          <AlertCircle size={16} color={ob.error} />
          <Text style={styles.errorText}>{error}</Text>
          <X size={14} color={ob.error} />
        </Pressable>
      )}
    </>
  );

  const titles: Record<Step, [string, string]> = {
    choice: ['', ''],
    login: ['Welcome back!', 'Sign in to discover fresh cuts and track your deliveries.'],
    signup: ['Join BrisketBox', 'Create your account and enjoy fresh cuts delivered to your doorstep.'],
    phone: ['Sign in with OTP', 'Enter your 10-digit mobile number to receive a verification code.'],
    code: ['Verify your code', 'Enter the 6-digit code sent to confirm your account.'],
    forgot: ['Forgot your password?', 'Enter your registered email or mobile number to receive password reset instructions.'],
    reset: ['Reset password', 'Enter the 6-digit verification code and choose your new password.'],
  };

  // Drag from the left edge to go back. On the first step the whole screen follows the finger;
  // on later steps the form does.
  const canSwipe = !sealed && !closing && !(allowGuest && atStart);
  const swipe = useMemo(() => {
    const settle = () => {
      const value = atStart ? presence : drag;
      Animated.timing(value, { toValue: atStart ? 1 : 0, duration: 180, easing: easeOut, useNativeDriver: nativeDriver }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => canSwipe && g.x0 < 32 && g.dx > 10 && g.dx > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const dx = Math.max(0, g.dx);
        if (atStart) presence.setValue(Math.max(0, 1 - dx / windowWidth));
        else drag.setValue(dx);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx < windowWidth * 0.35 && g.vx < 0.5) return settle();
        haptics.back();
        if (!atStart) drag.setValue(0);
        setSwipes((n) => n + 1);
      },
      onPanResponderTerminate: settle,
    });
  }, [canSwipe, atStart, presence, drag, windowWidth]);
  useEffect(() => { if (swipes) backRef.current(); }, [swipes]);

  const contentStyle = {
    opacity: stepAnim,
    transform: [{ translateX: stepAnim.interpolate({ inputRange: [0, 1], outputRange: [direction * 56, 0] }) }, { translateX: shake }, { translateX: drag }],
  };

  return (
    <IntroContext.Provider value={!navigated && !introSeen}>
    <Animated.View
      {...swipe.panHandlers}
      style={[styles.overlay, { pointerEvents: closing ? 'none' : 'auto', transform: [{ translateX: presence.interpolate({ inputRange: [0, 1], outputRange: [windowWidth, 0] }) }] }]}
    >
      <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
        <View style={{ flex: 1, paddingBottom: keyboard }}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollOuter}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior="never"
          >
            {/* Food-photography header: runs under the status bar, logo on its clear left side */}
            <View style={{ height: heroHeight, width: '100%' }}>
              <Image
                source={require('../../assets/onboarding/login-hero.webp')}
                style={styles.heroPhoto}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />

              <View style={[styles.brand, { top: insets.top + (step === initial ? 14 : 50) }]}>
                <Reveal delay={0} duration={240} fromScale={0.94}>
                <Image
                  source={require('../../assets/onboarding/logo-stacked.png')}
                  style={step === initial ? styles.brandLogo : styles.brandLogoSmall}
                  resizeMode="contain"
                  accessibilityRole="image"
                  accessibilityLabel="BrisketBox"
                />
                </Reveal>
                <Reveal delay={60} rise={6} style={{ alignItems: 'center' }}>
                <Text style={[styles.brandSlogan, windowWidth < 380 && { maxWidth: 112, textAlign: 'center' }]}>Freshness Sealed with Flavour.</Text>
                <Svg width={92} height={10} viewBox="0 0 92 10">
                  <Path d="M2 9 Q46 -3 90 5 Q46 1 2 9 Z" fill={ob.red} />
                </Svg>
                </Reveal>
              </View>

              <View style={[styles.topBar, { top: insets.top + 6 }]}>
                {step !== initial ? (
                  <Pressable onPress={back} style={styles.round} accessibilityLabel="Back" accessibilityRole="button" hitSlop={8}>
                    <ArrowLeft size={20} color={ob.text} />
                  </Pressable>
                ) : (
                  <View style={{ width: 44 }} />
                )}
                {!allowGuest && (
                  <Pressable onPress={close} style={styles.round} accessibilityLabel="Close" accessibilityRole="button" hitSlop={8}>
                    <X size={20} color={ob.text} />
                  </Pressable>
                )}
              </View>
            </View>

            <View style={styles.sheetBody}>

            {step === 'choice' ? (
              <Reveal delay={90} rise={12}>
                <View style={styles.choice}>
                  <Text style={styles.heroCenter} accessibilityRole="header">Welcome back!</Text>
                  <Text style={styles.heroSubCenter}>Sign in to discover fresh cuts and track your deliveries.</Text>

                  <View style={{ gap: 14, marginTop: 20 }}>
                    {otpEnabled ? (
                      <>
                        {renderPhoneInput('Mobile number', 'Enter your 10-digit mobile number')}
                        {feedbackBanners}
                        <Pressable
                          style={({ pressed }) => [styles.primary, (!validMobile(phone) || loading) && styles.disabledBtn, pressed && !loading && styles.pressed]}
                          onPress={sendPhoneCode}
                          disabled={!validMobile(phone) || loading}
                          accessibilityRole="button"
                        >
                          {loadingKind === 'form' ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                          ) : (
                            <View style={styles.btnInner}>
                              <Text style={styles.primaryText}>Continue with OTP</Text>
                              <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                            </View>
                          )}
                        </Pressable>
                        {orDivider}
                        {googleButton}
                        <Pressable onPress={() => go('login')} style={styles.secondary} accessibilityRole="button">
                          <Text style={styles.secondaryText}>Sign in with Email &amp; Password</Text>
                        </Pressable>
                      </>
                    ) : (
                      <>
                        <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={() => go('login')} accessibilityRole="button">
                          <View style={styles.btnInner}>
                            <Text style={styles.primaryText}>Sign In</Text>
                            <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                          </View>
                        </Pressable>
                        <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={() => go('signup')} accessibilityRole="button">
                          <Text style={styles.secondaryText}>Create an account</Text>
                        </Pressable>
                        {orDivider}
                        {googleButton}
                      </>
                    )}
                  </View>

                  {allowGuest && (
                    <Pressable style={styles.guestBtn} onPress={close} accessibilityRole="button">
                      <Text style={styles.guest}>Explore Fresh Cuts as Guest</Text>
                    </Pressable>
                  )}
                  {brandBanner}
                  {legal}
                </View>
              </Reveal>
            ) : (
              <Animated.View style={contentStyle}>
                <Reveal delay={90} rise={12}>
                  <Text style={styles.title} accessibilityRole="header">{titles[step][0]}</Text>
                </Reveal>
                <Reveal delay={120}>
                  <Text style={styles.subtitle}>{titles[step][1]}</Text>
                </Reveal>

                {step === 'login' && (
                  <View style={styles.formGap}>
                    <Reveal delay={140} rise={10}>
                    {renderInput(
                      'identifier',
                      'Email or mobile number',
                      <Mail size={18} color={ob.faint} />,
                      {
                        value: identifier,
                        onChangeText: (v) => { setIdentifier(v); clearFeedback(); },
                        placeholder: 'Enter your email or mobile number',
                        autoCapitalize: 'none',
                        keyboardType: 'email-address',
                        autoComplete: 'email',
                      }
                    )}
                    </Reveal>
                    <Reveal delay={170} rise={10}>
                    {renderInput(
                      'login_password',
                      'Password',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: password,
                        onChangeText: (v) => { setPassword(v); clearFeedback(); },
                        placeholder: 'Enter your password',
                        secureTextEntry: !showPassword,
                        autoCapitalize: 'none',
                        autoCorrect: false,
                        autoComplete: 'current-password',
                        accessibilityLabel: 'Password',
                      },
                      <Pressable onPress={() => setShowPassword((s) => !s)} style={styles.eyeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                        {showPassword ? <EyeOff size={18} color={ob.muted} /> : <Eye size={18} color={ob.muted} />}
                      </Pressable>
                    )}
                    </Reveal>

                    <Reveal delay={190} style={styles.forgotLinkWrap}>
                    <Pressable onPress={() => go('forgot')} style={styles.forgotLinkBtn} hitSlop={8} accessibilityRole="button">
                      <Text style={styles.forgotLink}>Forgot password?</Text>
                    </Pressable>
                    </Reveal>

                    {feedbackBanners}

                    <Reveal delay={210} rise={10}>
                    <Pressable
                      style={({ pressed }) => [styles.primary, loading && styles.disabledBtn, pressed && !loading && styles.pressed]}
                      onPress={doLogin}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      {loadingKind === 'form' ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <View style={styles.btnInner}>
                          <Text style={styles.primaryText}>Sign In</Text>
                          <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                        </View>
                      )}
                    </Pressable>
                    </Reveal>

                    <Reveal delay={240} style={{ gap: 10 }}>
                    {orDivider}
                    {googleButton}
                    </Reveal>

                    {otpEnabled && (
                      <Pressable style={styles.secondary} onPress={() => go('phone')} accessibilityRole="button">
                        <Text style={styles.secondaryText}>Sign in with Mobile OTP</Text>
                      </Pressable>
                    )}

                    <Reveal delay={260}>
                    <Pressable onPress={() => go('signup')} style={styles.switchWrap} accessibilityRole="button">
                      <Text style={styles.switch}>
                        New to BrisketBox? <Text style={styles.switchLink}>Create an account</Text>
                      </Text>
                    </Pressable>
                    </Reveal>

                    <Reveal delay={280} style={{ gap: 10 }}>
                    {allowGuest && (
                      <Pressable style={styles.guestBtn} onPress={close} accessibilityRole="button">
                        <Text style={styles.guest}>Explore Fresh Cuts as Guest</Text>
                      </Pressable>
                    )}

                    {brandBanner}
                    </Reveal>
                  </View>
                )}

                {step === 'signup' && (
                  <View style={styles.formGap}>
                    {renderInput(
                      'name',
                      'Full name',
                      <UserIcon size={18} color={ob.faint} />,
                      {
                        value: name,
                        onChangeText: (v) => { setName(v); clearFeedback(); },
                        placeholder: 'Enter your full name',
                        autoCapitalize: 'words',
                        autoComplete: 'name',
                      }
                    )}
                    {renderPhoneInput('Mobile number', '10-digit mobile number (optional)')}
                    {renderInput(
                      'email',
                      'Email address',
                      <Mail size={18} color={ob.faint} />,
                      {
                        value: email,
                        onChangeText: (v) => { setEmail(v); clearFeedback(); },
                        placeholder: 'Enter your email address',
                        autoCapitalize: 'none',
                        keyboardType: 'email-address',
                        autoComplete: 'email',
                      }
                    )}
                    {renderInput(
                      'signup_password',
                      'Password',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: password,
                        onChangeText: (v) => { setPassword(v); clearFeedback(); },
                        placeholder: 'At least 6 characters',
                        secureTextEntry: !showPassword,
                        autoCapitalize: 'none',
                        autoCorrect: false,
                        autoComplete: 'new-password',
                        accessibilityLabel: 'Password',
                      },
                      <Pressable onPress={() => setShowPassword((s) => !s)} style={styles.eyeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                        {showPassword ? <EyeOff size={18} color={ob.muted} /> : <Eye size={18} color={ob.muted} />}
                      </Pressable>
                    )}
                    {renderInput(
                      'signup_confirm',
                      'Confirm password',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: confirmPassword,
                        onChangeText: (v) => { setConfirmPassword(v); clearFeedback(); },
                        placeholder: 'Re-enter your password',
                        secureTextEntry: !showConfirmPassword,
                        autoCapitalize: 'none',
                        autoCorrect: false,
                        autoComplete: 'new-password',
                        accessibilityLabel: 'Confirm password',
                      },
                      <Pressable onPress={() => setShowConfirmPassword((s) => !s)} style={styles.eyeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}>
                        {showConfirmPassword ? <EyeOff size={18} color={ob.muted} /> : <Eye size={18} color={ob.muted} />}
                      </Pressable>
                    )}

                    {feedbackBanners}

                    <Pressable
                      style={({ pressed }) => [styles.primary, loading && styles.disabledBtn, pressed && !loading && styles.pressed]}
                      onPress={submitSignup}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      {loadingKind === 'form' ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <View style={styles.btnInner}>
                          <Text style={styles.primaryText}>{emailCodeNeeded ? 'Verify Email & Sign Up' : 'Sign Up'}</Text>
                          <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                        </View>
                      )}
                    </Pressable>

                    {orDivider}
                    {googleButton}

                    <Pressable onPress={() => go('login')} style={styles.switchWrap} accessibilityRole="button">
                      <Text style={styles.switch}>
                        Already have an account? <Text style={styles.switchLink}>Sign In</Text>
                      </Text>
                    </Pressable>

                    {legal}
                    {brandBanner}
                  </View>
                )}

                {step === 'phone' && (
                  <View style={styles.formGap}>
                    {renderPhoneInput('Mobile number', 'Enter your 10-digit mobile number')}
                    {feedbackBanners}
                    <Pressable
                      style={({ pressed }) => [styles.primary, loading && styles.disabledBtn, pressed && !loading && styles.pressed]}
                      onPress={sendPhoneCode}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      {loadingKind === 'form' ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <View style={styles.btnInner}>
                          <Text style={styles.primaryText}>Send OTP</Text>
                          <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                        </View>
                      )}
                    </Pressable>
                    <Pressable onPress={() => go('login')} style={styles.switchWrap} accessibilityRole="button">
                      <Text style={styles.switchLink}>Back to Sign In</Text>
                    </Pressable>
                    {legal}
                  </View>
                )}

                {step === 'forgot' && (
                  <View style={styles.formGap}>
                    {renderInput(
                      'forgot_identifier',
                      'Email or mobile number',
                      <Mail size={18} color={ob.faint} />,
                      {
                        value: identifier,
                        onChangeText: (v) => { setIdentifier(v); clearFeedback(); },
                        placeholder: 'Enter your email or mobile number',
                        autoCapitalize: 'none',
                        keyboardType: 'email-address',
                        autoComplete: 'email',
                      }
                    )}
                    {feedbackBanners}
                    <Pressable
                      style={({ pressed }) => [styles.primary, loading && styles.disabledBtn, pressed && !loading && styles.pressed]}
                      onPress={sendResetCode}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      {loadingKind === 'form' ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <View style={styles.btnInner}>
                          <Text style={styles.primaryText}>Continue</Text>
                          <ArrowRight size={17} color="#ffffff" strokeWidth={2.5} />
                        </View>
                      )}
                    </Pressable>
                    <Pressable onPress={() => go('login')} style={styles.switchWrap} accessibilityRole="button">
                      <Text style={styles.switchLink}>Back to Sign In</Text>
                    </Pressable>
                  </View>
                )}

                {step === 'reset' && (
                  <View style={styles.formGap}>
                    {renderInput(
                      'reset_code',
                      'Verification code',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: resetCode,
                        onChangeText: (v) => { setResetCode(v.replace(/[^0-9]/g, '').slice(0, 6)); clearFeedback(); },
                        placeholder: 'Enter 6-digit code',
                        keyboardType: 'number-pad',
                        maxLength: 6,
                        autoComplete: 'one-time-code',
                      }
                    )}
                    {renderInput(
                      'reset_new_password',
                      'New password',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: newPassword,
                        onChangeText: (v) => { setNewPassword(v); clearFeedback(); },
                        placeholder: 'At least 6 characters',
                        secureTextEntry: !showNewPassword,
                        autoCapitalize: 'none',
                        autoCorrect: false,
                        autoComplete: 'new-password',
                        accessibilityLabel: 'New password',
                      },
                      <Pressable onPress={() => setShowNewPassword((s) => !s)} style={styles.eyeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={showNewPassword ? 'Hide password' : 'Show password'}>
                        {showNewPassword ? <EyeOff size={18} color={ob.muted} /> : <Eye size={18} color={ob.muted} />}
                      </Pressable>
                    )}
                    {renderInput(
                      'reset_confirm_password',
                      'Confirm new password',
                      <Lock size={18} color={ob.faint} />,
                      {
                        value: confirmNewPassword,
                        onChangeText: (v) => { setConfirmNewPassword(v); clearFeedback(); },
                        placeholder: 'Re-enter new password',
                        secureTextEntry: !showConfirmPassword,
                        autoCapitalize: 'none',
                        autoCorrect: false,
                        autoComplete: 'new-password',
                        accessibilityLabel: 'Confirm new password',
                      },
                      <Pressable onPress={() => setShowConfirmPassword((s) => !s)} style={styles.eyeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}>
                        {showConfirmPassword ? <EyeOff size={18} color={ob.muted} /> : <Eye size={18} color={ob.muted} />}
                      </Pressable>
                    )}

                    {feedbackBanners}

                    <Pressable
                      style={({ pressed }) => [styles.primary, loading && styles.disabledBtn, pressed && !loading && styles.pressed]}
                      onPress={doReset}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      {loadingKind === 'form' ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={styles.primaryText}>Reset Password</Text>
                      )}
                    </Pressable>

                    <Pressable onPress={sendResetCode} style={styles.switchWrap} disabled={loading} accessibilityRole="button">
                      <Text style={styles.switchLink}>Send the code again</Text>
                    </Pressable>
                  </View>
                )}

                {step === 'code' && (
                  <View style={{ marginTop: 14, gap: 12 }}>
                    <VerificationCode
                      sentTo={codeFor === 'phone' ? `+91 ${cleanPhone(phone)}` : email.trim().toLowerCase()}
                      loading={loading}
                      error={error}
                      onSubmit={verify}
                      onResend={resend}
                    />
                    {codeFor === 'phone' && (
                      <Pressable onPress={() => go('phone')} style={styles.switchWrap} accessibilityRole="button">
                        <Text style={styles.switchLink}>Change mobile number</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </Animated.View>
            )}
            </View>
          </ScrollView>
        </View>
      </SafeAreaView>
      {sealed && <SealedStamp />}
    </Animated.View>
    </IntroContext.Provider>
  );
};

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: ob.bg, zIndex: 1000 },
  scrollOuter: {
    flexGrow: 1,
    paddingBottom: 32,
    width: '100%',
    maxWidth: ob.maxWidth,
    alignSelf: 'center',
  },
  heroPhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: ob.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { position: 'absolute', left: 10, alignItems: 'center' },
  brandLogo: { width: 148, height: 77 },
  brandLogoSmall: { width: 112, height: 58 },
  sheetBody: {
    flex: 1,
    backgroundColor: ob.bg,
    paddingHorizontal: 24,
    paddingTop: 6,
  },
  brandSlogan: {
    marginTop: 6,
    marginBottom: 2,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: font.semiboldItalic,
    color: ob.text,
  },
  choice: { flex: 1, paddingTop: 4 },
  heroCenter: {
    color: ob.text,
    fontSize: 28,
    lineHeight: 34,
    fontFamily: font.bold,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroSubCenter: {
    color: ob.muted,
    fontSize: 14,
    lineHeight: 21,
    fontFamily: font.regular,
    marginTop: 6,
    textAlign: 'center',
  },
  title: {
    color: ob.text,
    fontSize: 30,
    lineHeight: 36,
    fontFamily: font.extrabold,
    letterSpacing: -0.3,
  },
  subtitle: {
    color: ob.muted,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: font.regular,
    marginTop: 6,
    maxWidth: 300,
  },
  formGap: { gap: 10, marginTop: 14 },
  fieldGroup: { gap: 6 },
  fieldLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: font.semibold,
    color: ob.text,
  },
  inputWrap: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ob.bg,
    borderRadius: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: ob.border,
  },
  inputWrapFocused: {
    borderColor: ob.red,
    borderWidth: 1.5,
  },
  inputIcon: { width: 20, alignItems: 'center' },
  input: {
    flex: 1,
    color: ob.text,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: font.medium,
    height: '100%',
  },
  cc: {
    paddingRight: 10,
    marginRight: 2,
    borderRightWidth: 1,
    borderRightColor: ob.border,
    justifyContent: 'center',
    height: 28,
  },
  ccText: { color: ob.text, fontSize: 15, fontFamily: font.semibold },
  eyeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  forgotLinkWrap: { alignSelf: 'flex-end', marginTop: -4 },
  forgotLinkBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  forgotLink: { color: ob.red, fontSize: 13, lineHeight: 18, fontFamily: font.semibold },
  primary: {
    backgroundColor: ob.red,
    borderRadius: 13,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryText: { color: '#ffffff', fontSize: 15, lineHeight: 20, fontFamily: font.semibold },
  disabledBtn: { opacity: 0.6 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  secondary: {
    borderRadius: 13,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ob.surface,
    borderWidth: 1,
    borderColor: ob.border,
  },
  secondaryText: { color: ob.text, fontSize: 14, lineHeight: 20, fontFamily: font.semibold },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 2,
  },
  orLine: { flex: 1, height: 1, backgroundColor: ob.border },
  orText: { color: ob.muted, fontSize: 12, lineHeight: 16, fontFamily: font.semibold },
  google: {
    height: 50,
    borderRadius: 13,
    backgroundColor: ob.bg,
    borderWidth: 1,
    borderColor: ob.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: { fontSize: 15, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  switchWrap: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: 6 },
  switch: { color: ob.muted, fontSize: 14, lineHeight: 20, fontFamily: font.regular },
  switchLink: { color: ob.red, fontFamily: font.bold, fontSize: 14 },
  guestBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  guest: { color: ob.muted, fontSize: 14, fontFamily: font.semibold },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: { flex: 1, color: ob.ok, fontSize: 13, lineHeight: 18, fontFamily: font.semibold },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { flex: 1, color: ob.error, fontSize: 13, lineHeight: 18, fontFamily: font.medium },
  brandFooter: {
    marginTop: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FFF1F3',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  brandFooterSep: { width: 1, height: 26, backgroundColor: '#FBCFE8' },
  brandFooterText: { flexShrink: 1, fontSize: 13, lineHeight: 18, fontFamily: font.semiboldItalic, color: ob.red },
  legal: {
    color: ob.muted,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: font.regular,
    textAlign: 'center',
    marginTop: 10,
  },
  legalLink: { color: ob.red, fontFamily: font.semibold, textDecorationLine: 'underline' },
});
