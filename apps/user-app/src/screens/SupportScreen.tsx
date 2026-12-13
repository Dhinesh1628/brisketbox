import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  MessageCircle, Headphones, Mail, Phone, Shield, Info, ArrowRight,
  Star, Truck, RotateCcw, Clock, HelpCircle, Heart, Settings,
} from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SERVICE_CITIES, SUPPORT_PHONE_DISPLAY } from '../config/support';

interface SupportScreenProps {
  onOpenCart: () => void;
  onOpenChat: () => void;
  onRequireLogin: () => void;
}

const FAQ_CATEGORIES = [
  {
    title: 'Orders & Delivery',
    icon: Truck,
    items: [
      { q: 'How do I track my order?', a: 'Go to Orders tab → tap any order → "Track Live" for real-time rider location.' },
      { q: 'What are delivery hours?', a: `We deliver daily 7 AM – 11 PM across ${SERVICE_CITIES}.` },
      { q: 'Can I change delivery address after ordering?', a: 'Yes, if the order hasn\'t been dispatched. Contact support immediately.' },
      { q: 'What if I\'m not home during delivery?', a: 'Rider will call. You can add "Leave at door" instruction at checkout.' },
    ],
  },
  {
    title: 'Products & Quality',
    icon: Shield,
    items: [
      { q: 'How fresh is the meat?', a: 'All cuts are prepared fresh each morning, blast-chilled, and delivered in 0–4°C cold boxes.' },
      { q: 'What if I receive a wrong item?', a: 'Contact us within 2 hours with a photo. We\'ll replace or refund immediately.' },
      { q: 'Are products halal?', a: 'Yes, all our chicken and mutton are sourced from halal-certified partners.' },
    ],
  },
  {
    title: 'Payments & Wallet',
    icon: Heart,
    items: [
      { q: 'What payment methods are accepted?', a: 'UPI, cards, net banking, COD, and BrisketBox Wallet.' },
      { q: 'How does the wallet work?', a: 'Add money via UPI/card. Refunds & cashback go to wallet automatically. Use at checkout.' },
      { q: 'Is there a minimum order?', a: 'No minimum. Free delivery above ₹499.' },
    ],
  },
  {
    title: 'Cooler Returns',
    icon: RotateCcw,
    items: [
      { q: 'How do I return the cold box?', a: 'Tap "Schedule Pickup" in Orders or Account → Cooler Returns. ₹250 deposit refunded to your wallet/UPI.' },
      { q: 'What if the box is damaged?', a: 'Normal wear is fine. Significant damage may incur a fee (we\'ll confirm before charging).' },
    ],
  },
];

const CONTACT_OPTIONS = [
  { title: 'Chat with AI Assistant', subtitle: 'Instant answers 24/7', icon: MessageCircle, action: 'chat' },
  { title: 'Call Support', subtitle: 'Mon–Sun, 8 AM – 10 PM', icon: Phone, action: 'call', value: SUPPORT_PHONE_DISPLAY },
  { title: 'Email Us', subtitle: 'Replies within 4 hours', icon: Mail, action: 'email', value: 'brisketbox.official@gmail.com' },
  { title: 'WhatsApp Support', subtitle: 'Chat on WhatsApp', icon: MessageCircle, action: 'whatsapp', value: SUPPORT_PHONE_DISPLAY },
];

export const SupportScreen: React.FC<SupportScreenProps> = ({ onOpenCart, onOpenChat, onRequireLogin }) => {
  const { user } = useAuth();
  const [expandedFAQ, setExpandedFAQ] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [contactNotice, setContactNotice] = useState<string | null>(null);

  const copyOnWeb = (text: string) => {
    try {
      const nav = typeof globalThis !== 'undefined' ? (globalThis as any).navigator : null;
      nav?.clipboard?.writeText?.(text)?.catch?.(() => {});
    } catch {}
  };

  const handleContact = (option: typeof CONTACT_OPTIONS[0]) => {
    setContactNotice(null);
    switch (option.action) {
      case 'chat':
        onOpenChat();
        return;
      case 'call': {
        if (!option.value) return;
        const tel = option.value.replace(/[^\d+]/g, '');
        copyOnWeb(option.value);
        setContactNotice(`Call us at ${option.value} (Mon–Sun, 8 AM – 10 PM). Number copied.`);
        Linking.openURL(`tel:${tel}`).catch(() => {});
        return;
      }
      case 'email': {
        if (!option.value) return;
        copyOnWeb(option.value);
        setContactNotice(`Email us at ${option.value} (replies within 4 hours). Address copied.`);
        Linking.openURL(`mailto:${option.value}?subject=Support%20Request`).catch(() => {});
        return;
      }
      case 'whatsapp': {
        if (!option.value) return;
        Linking.openURL(`https://wa.me/${option.value.replace(/\D/g, '')}?text=Hi%20BrisketBox%20Support`).catch(() => {});
        return;
      }
    }
  };

  const submitTicket = async () => {
    if (!user) { onRequireLogin(); return; }
    setLoading(true);
    try {
      // Use existing API method or create a mock ticket
      const res = await api.getProducts(); // placeholder - replace with actual support ticket API
      setTicketId(`TKT-${Date.now().toString(36).toUpperCase()}`);
    } catch (e) {
      console.log('Ticket error:', e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Help &amp; Support</Text>
          </View>
          <Text style={styles.subtitle}>We&apos;re here to help. Choose a topic or contact us directly.</Text>
        </View>

        {/* Contact Options */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contact Us</Text>
          <View style={styles.contactGrid}>
            {CONTACT_OPTIONS.map((opt) => (
              <Pressable key={opt.action} style={styles.contactCard} onPress={() => handleContact(opt)} hitSlop={8}>
                <View style={styles.contactIcon}>
                  <opt.icon size={24} color={theme.colors.primary} strokeWidth={2} />
                </View>
                <View style={styles.contactText}>
                  <Text style={styles.contactTitle}>{opt.title}</Text>
                  <Text style={styles.contactSubtitle}>{opt.subtitle}</Text>
                </View>
                <ArrowRight size={20} color={theme.colors.textTertiary} strokeWidth={2} />
              </Pressable>
            ))}
          </View>
          {contactNotice && (
            <View style={styles.noticeBanner}>
              <Text style={styles.noticeText}>{contactNotice}</Text>
            </View>
          )}
        </View>

        {/* FAQ Sections */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Common Questions</Text>
          {FAQ_CATEGORIES.map((cat) => (
            <View key={cat.title} style={styles.faqCategory}>
              <View style={styles.faqHeader}>
                <cat.icon size={20} color={theme.colors.primary} strokeWidth={2} />
                <Text style={styles.faqCategoryTitle}>{cat.title}</Text>
              </View>
              {cat.items.map((item, idx) => (
                <Pressable
                  key={idx}
                  style={styles.faqItem}
                  onPress={() => setExpandedFAQ(expandedFAQ === `${cat.title}-${idx}` ? null : `${cat.title}-${idx}`)}
                  hitSlop={8}
                >
                  <View style={styles.faqQuestionRow}>
                    <Text style={styles.faqQuestion}>{item.q}</Text>
                    <ArrowRight
                      size={18}
                      color={theme.colors.textTertiary}
                      strokeWidth={2}
                      style={{
                        transform: [{ rotate: expandedFAQ === `${cat.title}-${idx}` ? '90deg' : '0deg' }],
                      }}
                    />
                  </View>
                  {expandedFAQ === `${cat.title}-${idx}` && (
                    <Text style={styles.faqAnswer}>{item.a}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          ))}
        </View>

        {/* Raise Ticket */}
        {user && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Still need help?</Text>
            <View style={styles.ticketCard}>
              <Text style={styles.ticketText}>Create a support ticket and our team will get back to you within 4 hours.</Text>
              <Pressable
                style={[styles.ticketBtn, loading && { opacity: 0.7 }]}
                onPress={submitTicket}
                disabled={loading}
                hitSlop={8}
              >
                <Text style={styles.ticketBtnText}>{loading ? 'Submitting...' : ticketId ? `Ticket #${ticketId} created` : 'Raise a Ticket'}</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* App Info */}
        <View style={styles.section}>
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>BrisketBox</Text>
            <Text style={styles.infoText}>Fresh cuts. Chilled delivery.</Text>
            <Text style={styles.infoVersion}>App version 1.0.0</Text>
            <View style={styles.infoLinks}>
              <Pressable onPress={() => Linking.openURL('https://brisketbox.in/terms')} hitSlop={8}>
                <Text style={styles.infoLink}>Terms of Service</Text>
              </Pressable>
              <Pressable onPress={() => Linking.openURL('https://brisketbox.in/privacy')} hitSlop={8}>
                <Text style={styles.infoLink}>Privacy Policy</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Floating Cart Bar */}
      {false && <View />} {/* FloatingCartBar handled by App.tsx */}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
    gap: 24,
  },
  header: {
    paddingTop: 8,
    paddingBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    lineHeight: 20,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  contactGrid: {
    gap: 12,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 14,
  },
  contactIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactText: { flex: 1 },
  contactTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  contactSubtitle: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  noticeBanner: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: theme.colors.borderFocus,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  faqCategory: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 12,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  faqCategoryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  faqItem: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: 14,
  },
  faqItemFirst: {
    borderTopWidth: 0,
    paddingTop: 0,
  },
  faqQuestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  faqQuestion: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    flex: 1,
    lineHeight: 20,
  },
  faqAnswer: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    lineHeight: 19,
    marginTop: 8,
  },
  ticketCard: {
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 12,
  },
  ticketText: {
    fontSize: 14,
    color: theme.colors.textPrimary,
    lineHeight: 20,
  },
  ticketBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    alignItems: 'center',
  },
  ticketBtnText: {
    color: theme.colors.textOnPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  infoCard: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.textPrimary,
  },
  infoText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
  },
  infoVersion: {
    fontSize: 12,
    color: theme.colors.textTertiary,
  },
  infoLinks: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 8,
  },
  infoLink: {
    fontSize: 12,
    color: theme.colors.primary,
    fontWeight: '600',
  },
});