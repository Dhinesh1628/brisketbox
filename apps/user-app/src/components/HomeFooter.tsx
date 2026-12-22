import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { ChevronDown, Scissors, Package, Clock, KeyRound } from 'lucide-react-native';
import { theme } from '../theme';
import { FAQ, WHY, PAGES, SITE_URL, LEGAL_NAME, GSTIN, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '../config/support';

interface Props {
  onOpenGroups: () => void;
  onOpenChat: () => void;
}

const Link = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    style={styles.link}
    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Text style={styles.linkText}>{label}</Text>
  </Pressable>
);

const open = (path: string) => Linking.openURL(`${SITE_URL}${path}`).catch(() => {});

// The bottom of the website's home page: Why BrisketBox, Before you order (FAQ) and the footer.
export const HomeFooter: React.FC<Props> = ({ onOpenGroups, onOpenChat }) => {
  const [openQ, setOpenQ] = useState<number | null>(null);
  return (
    <View style={styles.wrap}>
      <Text style={styles.h2}>Why BrisketBox</Text>
      <View style={styles.why}>
        {WHY.map((w) => (
          <View key={w.title} style={styles.whyItem}>
            <WhyIcon name={w.icon} />
            <Text style={styles.whyTitle}>{w.title}</Text>
            <Text style={styles.whyText}>{w.text}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.h2, { marginTop: 24 }]}>Before you order</Text>
      <Text style={styles.sub}>Straight answers about your food and your delivery.</Text>
      <Pressable onPress={onOpenChat} style={styles.askBtn} accessibilityRole="button" accessibilityLabel="Ask us something else"><Text style={styles.ask}>Ask us something else</Text></Pressable>
      <View style={styles.faq}>
        {FAQ.map((f, i) => (
          <View key={f.q} style={i > 0 && styles.faqBorder}>
            <Pressable style={styles.q} onPress={() => setOpenQ(openQ === i ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: openQ === i }}>
              <Text style={styles.qText}>{f.q}</Text>
              <ChevronDown size={16} color={theme.colors.navy} style={openQ === i ? { transform: [{ rotate: '180deg' }] } : undefined} />
            </Pressable>
            {openQ === i && <Text style={styles.a}>{f.a}</Text>}
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Text style={styles.brand}>Brisket<Text style={{ color: theme.colors.primary }}>Box</Text></Text>
        <Text style={styles.tag}>Freshness Sealed with Flavour.</Text>
        <Text style={styles.sub}>Meat, seafood and eggs, delivered to your door in a cold box.</Text>

        <View style={styles.cols}>
          <View style={styles.col}>
            <Text style={styles.colTitle}>BrisketBox</Text>
            <Link label="About us" onPress={() => open(PAGES.about)} />
            <Link label="Contact" onPress={() => open(PAGES.contact)} />
            <Link label={`Help and support ${SUPPORT_PHONE_DISPLAY}`} onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {})} />
            <Link label="Order with your building" onPress={onOpenGroups} />
          </View>
          <View style={styles.col}>
            <Text style={styles.colTitle}>Policies</Text>
            <Link label="Delivery information" onPress={() => open(PAGES.delivery)} />
            <Link label="Refunds and cancellation" onPress={() => open(PAGES.refund)} />
            <Link label="Terms and conditions" onPress={() => open(PAGES.terms)} />
            <Link label="Privacy policy" onPress={() => open(PAGES.privacy)} />
          </View>
        </View>

        <View style={styles.legal}>
          <Text style={styles.legalText}>© 2026 BrisketBox. Operated by {LEGAL_NAME}. · GSTIN: {GSTIN}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
            <Link label="Ride with us" onPress={() => open(PAGES.rider)} />
            <Link label="Butcher partners" onPress={() => open(PAGES.partner)} />
          </View>
        </View>
      </View>
    </View>
  );
};

function WhyIcon({ name }: { name: string }) {
  const props = { size: 22, color: theme.colors.primary };
  if (name === 'cut') return <Scissors {...props} />;
  if (name === 'box') return <Package {...props} />;
  if (name === 'time') return <Clock {...props} />;
  return <KeyRound {...props} />;
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 24 },
  h2: { fontSize: 20, fontWeight: '900', color: theme.colors.navy },
  sub: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2, lineHeight: 19 },
  askBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginBottom: 8 },
  ask: { fontSize: 13, fontWeight: '800', color: theme.colors.primary, textDecorationLine: 'underline', paddingVertical: 6 },
  why: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.colors.border },
  whyItem: { width: '50%', paddingRight: 12, paddingVertical: 8, gap: 2 },
  whyIcon: { fontSize: 20 },
  whyTitle: { fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  whyText: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 17 },
  faq: { borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  faqBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  q: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8 },
  qText: { flex: 1, fontSize: 14, fontWeight: '800', color: theme.colors.navy },
  a: { paddingHorizontal: 14, paddingBottom: 14, fontSize: 13, lineHeight: 20, color: theme.colors.navyMuted },
  footer: { marginTop: 28, paddingTop: 20, borderTopWidth: 1, borderTopColor: theme.colors.border, gap: 4 },
  brand: { fontSize: 22, fontWeight: '900', color: theme.colors.navy },
  tag: { fontSize: 12, color: theme.colors.textSecondary },
  cols: { flexDirection: 'row', gap: 16, marginTop: 14 },
  col: { flex: 1 },
  colTitle: { fontSize: 14, fontWeight: '800', color: theme.colors.navy, marginBottom: 2 },
  link: { minHeight: 36, justifyContent: 'center' },
  linkText: { fontSize: 12, color: theme.colors.navyMuted, textDecorationLine: 'underline' },
  legal: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.colors.border, gap: 4 },
  legalText: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 17 },
});
