import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Flame, Play, X } from 'lucide-react-native';
import { getCookingGuide, getCookSteps, type CookStep, type Product } from '@brisketbox/shared';
import { theme } from '../theme';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Step-by-step cooking: one step per screen, with a countdown for the timed ones.
const CookMode: React.FC<{ name: string; steps: CookStep[]; onClose: () => void }> = ({ name, steps, onClose }) => {
  const [i, setI] = useState(0);
  const step = steps[i];
  const [left, setLeft] = useState<number | null>(step.seconds ?? null);
  const [running, setRunning] = useState(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const goStep = (n: number) => { setI(n); setLeft(steps[n].seconds ?? null); setRunning(false); };

  useEffect(() => {
    if (!running) return;
    tick.current = setInterval(() => {
      setLeft((l) => {
        if (l === null) return l;
        if (l <= 1) { setRunning(false); return 0; }
        return l - 1;
      });
    }, 1000);
    return () => { if (tick.current) clearInterval(tick.current); };
  }, [running]);

  const last = i === steps.length - 1;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.cookWrap}>
        <View style={styles.cookTop}>
          <Text style={styles.cookName} numberOfLines={1}>{name}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close cooking guide"><X size={22} color="#ffffff" /></Pressable>
        </View>
        <View style={styles.progress}>
          {steps.map((_, n) => <View key={n} style={[styles.seg, n <= i && styles.segOn]} />)}
        </View>
        <View style={styles.cookBody}>
          <Text style={styles.stepNo}>Step {i + 1} of {steps.length}</Text>
          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepText}>{step.text}</Text>
          {left !== null && (
            <View style={styles.timer}>
              <Text style={styles.timerText}>{mmss(left)}</Text>
              <Pressable
                style={styles.timerBtn}
                onPress={() => { if (left === 0) setLeft(step.seconds ?? 0); setRunning((r) => !r); }}
                accessibilityRole="button"
                accessibilityLabel={running ? 'Pause timer' : left === 0 ? 'Restart timer' : 'Start timer'}
              >
                <Text style={styles.timerBtnText}>{running ? 'Pause' : left === 0 ? 'Restart' : 'Start timer'}</Text>
              </Pressable>
            </View>
          )}
        </View>
        <View style={styles.cookNav}>
          <Pressable
            style={[styles.navBtn, i === 0 && { opacity: 0.4 }]}
            disabled={i === 0}
            onPress={() => goStep(i - 1)}
            accessibilityRole="button"
            accessibilityLabel="Previous step"
            accessibilityState={{ disabled: i === 0 }}
          >
            <Text style={styles.navText}>Back</Text>
          </Pressable>
          <Pressable
            style={[styles.navBtn, styles.navPrimary]}
            onPress={() => (last ? onClose() : goStep(i + 1))}
            accessibilityRole="button"
            accessibilityLabel={last ? 'Done cooking' : 'Next step'}
          >
            <Text style={styles.navText}>{last ? 'Done' : 'Next step'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

/** "How to cook it" card for the product page. Shows nothing when there is no guide. */
export const CookingGuideCard: React.FC<{ product: Product }> = ({ product }) => {
  const guide = getCookingGuide(product);
  const steps = getCookSteps(product);
  const [cooking, setCooking] = useState(false);
  if (!guide) return null;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Flame size={16} color={theme.colors.navy} />
        <Text style={styles.headText}>How to cook it</Text>
      </View>
      {guide.methods.map((m) => (
        <Text key={m.name} style={styles.line}><Text style={styles.bold}>{m.name}: </Text>{m.how}</Text>
      ))}
      {guide.tips.map((t) => <Text key={t} style={styles.line}>• {t}</Text>)}
      <Text style={styles.line}><Text style={styles.bold}>Is it done? </Text>{guide.doneCheck}</Text>
      {!!steps && (
        <Pressable style={styles.start} onPress={() => setCooking(true)} accessibilityRole="button" accessibilityLabel="Start cooking, step by step">
          <Play size={16} color="#ffffff" />
          <Text style={styles.startText}>Start cooking, step by step</Text>
        </Pressable>
      )}
      {cooking && !!steps && <CookMode name={product.name} steps={steps} onClose={() => setCooking(false)} />}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { marginTop: 16, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headText: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  line: { fontSize: 13, lineHeight: 19, color: theme.colors.navyMuted },
  bold: { fontWeight: '800', color: theme.colors.navy },
  start: { marginTop: 4, minHeight: 52, borderRadius: 12, backgroundColor: theme.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  startText: { color: '#ffffff', fontSize: 14, fontWeight: '900' },
  cookWrap: { flex: 1, backgroundColor: '#0b1220' },
  cookTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  cookName: { flex: 1, color: '#94a3b8', fontSize: 14, fontWeight: '700', marginRight: 12 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 16 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#1e293b' },
  segOn: { backgroundColor: theme.colors.primary },
  cookBody: { flex: 1, padding: 24, justifyContent: 'center', gap: 12 },
  stepNo: { color: '#94a3b8', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  stepTitle: { color: '#ffffff', fontSize: 32, fontWeight: '900', lineHeight: 38 },
  stepText: { color: '#cbd5e1', fontSize: 18, lineHeight: 27 },
  timer: { marginTop: 12, alignItems: 'center', gap: 12 },
  timerText: { color: '#ffffff', fontSize: 56, fontWeight: '900', fontVariant: ['tabular-nums'] },
  timerBtn: { paddingHorizontal: 28, height: 48, borderRadius: 24, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  timerBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 15 },
  cookNav: { flexDirection: 'row', gap: 12, padding: 16 },
  navBtn: { flex: 1, height: 54, borderRadius: 14, backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  navPrimary: { backgroundColor: theme.colors.primary },
  navText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
});
