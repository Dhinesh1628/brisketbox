import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { Bot, ChevronDown, ChevronRight, Mail, MessageCircle, PackageOpen, Phone, Search, Ticket, X } from 'lucide-react-native';
import { orderStatusLabel } from '@brisketbox/shared';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { assetUrl, config } from '../config';
import { PAGES, SITE_URL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '../config/support';
import { FAQ_CATEGORIES, TICKET_STATUS } from '../config/faq';
import { TicketSheet } from '../components/TicketSheet';
import { BottomSheet } from '../components/BottomSheet';
import Logo from '../components/Logo';
import { Reveal, useReducedMotion } from '../components/Motion';
import { Button, press } from '../components/account/ui';
import { ob, font } from '../config/onboardingTheme';

const SUPPORT_EMAIL = 'brisketbox.official@gmail.com';
const ENDED = ['DELIVERED', 'COOLER_RETURNED', 'CANCELLED', 'REFUNDED', 'RETURNED_TO_HUB'];
const RECENT_MS = 3 * 24 * 3600 * 1000;
const statusOf = (o: any) => String(o.orderStatus || o.status || '').toUpperCase().replace(/\s+/g, '_');
const dateText = (v?: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Active orders, plus recent ones: a wrong or poor item is only noticed after delivery.
const needsHelpList = (orders: any[]) => {
  const since = Date.now() - RECENT_MS;
  return orders
    .filter((o) => !ENDED.includes(statusOf(o)) || (statusOf(o) !== 'CANCELLED' && new Date(o.createdAt || 0).getTime() > since))
    .slice(0, 3);
};

function FaqRow({ q, a, open, onToggle }: { q: string; a: string; open: boolean; onToggle: () => void }) {
  const reduced = useReducedMotion();
  const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: reduced ? 0 : 180, useNativeDriver: false }).start();
  }, [open, reduced, turn]);
  return (
    <View style={styles.faqRow}>
      <Pressable style={styles.faqHead} onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={styles.faqQ}>{q}</Text>
        <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
          <ChevronDown size={18} color={ob.muted} />
        </Animated.View>
      </Pressable>
      {open && (
        <Reveal delay={0} duration={180} rise={4}>
          <Text style={styles.faqA}>{a}</Text>
        </Reveal>
      )}
    </View>
  );
}

interface SupportScreenProps {
  onOpenCart: () => void;
  onOpenChat: () => void;
  onRequireLogin: () => void;
}

export const SupportScreen: React.FC<SupportScreenProps> = ({ onOpenChat, onRequireLogin }) => {
  const { user } = useAuth();
  const userId = user?.id;
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [data, setData] = useState<{ orders: any[] | null; tickets: any[] | null; ordersFailed: boolean; ticketsFailed: boolean }>({ orders: null, tickets: null, ordersFailed: false, ticketsFailed: false });
  const [refreshing, setRefreshing] = useState(false);
  const [ticketFor, setTicketFor] = useState<{ orderNumber?: string } | null>(null);
  const [viewing, setViewing] = useState<any>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    if (!userId) return;
    const [o, t] = await Promise.allSettled([api.getMyOrders(), api.getMyTickets()]);
    if (!alive.current) return;
    const list = (r: PromiseSettledResult<any>) => (r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value : r.value?.orders || []) : null);
    setData({ orders: list(o), tickets: list(t), ordersFailed: o.status === 'rejected', ticketsFailed: t.status === 'rejected' });
  }, [userId]);
  useEffect(() => { load(); }, [load]);
  const { orders, tickets } = data;

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const raise = (orderNumber?: string) => (userId ? setTicketFor({ orderNumber }) : onRequireLogin());

  const open = (url: string, fallback: string) => {
    setNotice(null);
    Linking.openURL(url).catch(() => setNotice(fallback));
  };
  const whatsapp = () => open(`https://wa.me/${SUPPORT_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent('Hi BrisketBox Support')}`, `WhatsApp us on ${SUPPORT_PHONE_DISPLAY}.`);
  const contacts = [
    { title: 'Call Support', hint: 'Mon–Sun, 8 AM – 10 PM', action: 'Call Now', icon: Phone, run: () => open(`tel:${SUPPORT_PHONE}`, `Call us on ${SUPPORT_PHONE_DISPLAY}.`) },
    { title: 'WhatsApp Support', hint: 'Chat with our support team', action: 'Open WhatsApp', icon: MessageCircle, run: whatsapp },
    { title: 'Email Support', hint: 'Replies within 4 hours', action: 'Send Email', icon: Mail, run: () => open(`mailto:${SUPPORT_EMAIL}?subject=Support%20request`, `Email us at ${SUPPORT_EMAIL}.`) },
    { title: 'Raise a Ticket', hint: 'Report an issue to our team', action: 'Create Ticket', icon: Ticket, run: () => raise() },
  ];

  const helpOrders = needsHelpList(orders || []);
  const term = query.trim().toLowerCase();
  const matches = term
    ? FAQ_CATEGORIES.flatMap((c) => c.items).filter((i) => `${i.q} ${i.a}`.toLowerCase().includes(term))
    : [];
  const faqRow = (i: { q: string; a: string }) => (
    <FaqRow key={i.q} q={i.q} a={i.a} open={openFaq === i.q} onToggle={() => setOpenFaq(openFaq === i.q ? null : i.q)} />
  );

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[ob.red]} />}
      >
        <Reveal delay={0} duration={220} rise={6}>
          <Text style={styles.h1} accessibilityRole="header">How can we help?</Text>
          <Text style={styles.lead}>Find answers, get order assistance or talk to our support team.</Text>
          <View style={styles.search}>
            <Search size={18} color={ob.muted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search orders, delivery, payments..."
              placeholderTextColor={ob.muted}
              accessibilityLabel="Search questions"
              returnKeyType="search"
              autoCorrect={false}
            />
            {!!query && (
              <Pressable onPress={() => setQuery('')} style={styles.clear} accessibilityRole="button" accessibilityLabel="Clear search">
                <X size={18} color={ob.text} />
              </Pressable>
            )}
          </View>
        </Reveal>

        {term ? (
          <Reveal key="results" delay={0} duration={160} rise={4}>
            {matches.length ? (
              <View style={styles.card}>{matches.map(faqRow)}</View>
            ) : (
              <View style={styles.empty}>
                <Search size={28} color={ob.muted} />
                <Text style={styles.cardTitle}>No answers for &quot;{query.trim()}&quot;</Text>
                <Text style={styles.hint}>Try another word, or ask our team.</Text>
                <Button label="Raise a Support Ticket" onPress={() => raise()} />
              </View>
            )}
          </Reveal>
        ) : (
          <>
            {!!userId && (
              <View style={styles.section}>
                <Text style={styles.h2}>Need help with an order?</Text>
                {data.ordersFailed ? (
                  <View style={styles.empty}>
                    <Text style={styles.hint}>Could not load your orders.</Text>
                    <Button label="Try again" kind="ghost" onPress={load} />
                  </View>
                ) : orders === null ? (
                  <Text style={styles.hint}>Loading your orders…</Text>
                ) : helpOrders.length === 0 ? (
                  <View style={styles.empty}>
                    <PackageOpen size={28} color={ob.muted} />
                    <Text style={[styles.hint, { textAlign: 'center' }]}>No active or recent orders. For an older order, raise a ticket and choose it there.</Text>
                  </View>
                ) : (
                  helpOrders.map((o) => {
                    const items: any[] = o.items || [];
                    const number = o.orderNumber || o.id;
                    return (
                      <View key={o.id} style={[styles.card, styles.order]}>
                        {!!items[0] && <Image source={{ uri: assetUrl(items[0].image || items[0].imageUrl || `/images/products/${items[0].productId}.webp`) }} style={styles.thumb} />}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.cardTitle} numberOfLines={1}>{items.map((i) => i.name).join(', ')}</Text>
                          <Text style={styles.hint} numberOfLines={1}>#{number}</Text>
                          <Text style={styles.hint} numberOfLines={2}>{orderStatusLabel(o.orderStatus || o.status)} · {o.deliverySlot || dateText(o.createdAt)}</Text>
                        </View>
                        <Pressable style={(s) => [styles.getHelp, press(s)]} onPress={() => raise(number)} accessibilityRole="button" accessibilityLabel={`Get help with order ${number}`}>
                          <Text style={styles.getHelpText}>Get Help</Text>
                        </Pressable>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            <Reveal delay={80} duration={220} rise={8}>
              <View style={styles.ai}>
                <View style={styles.aiTop}>
                  <View style={styles.aiIcon}><Bot size={24} color="#ffffff" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.aiTitle}>BrisketBox Assistant</Text>
                    <Text style={styles.aiSmall}>AI assistant · Available 24/7</Text>
                  </View>
                </View>
                <Text style={styles.aiText}>Get instant answers about orders, deliveries, payments and products. It can make mistakes.</Text>
                <Button label="Start a Conversation" onPress={onOpenChat} />
                <Pressable onPress={whatsapp} style={styles.human} accessibilityRole="button">
                  <Text style={styles.aiSmall}>Not solved? <Text style={styles.humanLink}>Talk to a person on WhatsApp</Text></Text>
                </Pressable>
              </View>
            </Reveal>

            <View style={styles.section}>
              <Text style={styles.h2}>Contact support</Text>
              <View style={styles.grid}>
                {contacts.map((c) => (
                  <Pressable key={c.title} style={(s) => [styles.card, styles.contact, press(s)]} onPress={c.run} accessibilityRole="button" accessibilityLabel={c.title}>
                    <View style={styles.contactIcon}><c.icon size={20} color={ob.red} /></View>
                    <Text style={styles.cardTitle}>{c.title}</Text>
                    <Text style={[styles.hint, { flex: 1 }]}>{c.hint}</Text>
                    <Text style={styles.link}>{c.action}</Text>
                  </Pressable>
                ))}
              </View>
              {!!notice && <Text style={styles.hint} selectable accessibilityLiveRegion="polite">{notice}</Text>}
            </View>

            <View style={styles.section}>
              <Text style={styles.h2}>Common questions</Text>
              {FAQ_CATEGORIES.map((c) => (
                <View key={c.title} style={styles.card}>
                  <View style={styles.faqCategory}>
                    <c.icon size={18} color={ob.red} />
                    <Text style={styles.cardTitle}>{c.title}</Text>
                  </View>
                  {c.items.map(faqRow)}
                </View>
              ))}
            </View>

            <View style={[styles.card, styles.more]}>
              <Text style={styles.h2}>Still need help?</Text>
              <Text style={styles.hint}>Tell us what happened and our support team will get back to you.</Text>
              <Button label="Raise a Support Ticket" onPress={() => raise()} />
            </View>

            {!!userId && (
              <View style={styles.section}>
                <Text style={styles.h2}>Your tickets</Text>
                {data.ticketsFailed ? (
                  <View style={styles.empty}>
                    <Text style={styles.hint}>Could not load your tickets.</Text>
                    <Button label="Try again" kind="ghost" onPress={load} />
                  </View>
                ) : !tickets?.length ? (
                  <Text style={styles.hint}>{tickets ? 'Tickets you raise will appear here with their status.' : 'Loading your tickets…'}</Text>
                ) : (
                  tickets.map((t) => {
                    const s = TICKET_STATUS[t.status] || TICKET_STATUS.OPEN;
                    return (
                      <Pressable key={t.id} style={(st) => [styles.card, styles.ticket, press(st)]} onPress={() => setViewing(t)} accessibilityRole="button" accessibilityLabel={`View ticket ${t.id}, ${s.label}`}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.cardTitle} numberOfLines={1}>{t.id}</Text>
                          <Text style={styles.hint} numberOfLines={1}>{t.category} · {dateText(t.createdAt)}</Text>
                        </View>
                        <View style={[styles.pill, { backgroundColor: s.bg }]}><Text style={[styles.pillText, { color: s.fg }]}>{s.label}</Text></View>
                        <ChevronRight size={18} color={ob.muted} />
                      </Pressable>
                    );
                  })
                )}
              </View>
            )}
          </>
        )}

        <View style={styles.footer}>
          <Logo width={180} />
          <Text style={styles.hint}>Fresh cuts. Chilled delivery.</Text>
          <View style={styles.links}>
            {[['Terms of Service', PAGES.terms], ['Privacy Policy', PAGES.privacy]].map(([label, path]) => (
              <Pressable key={label} style={styles.linkBtn} onPress={() => open(`${SITE_URL}${path}`, `${SITE_URL}${path}`)} accessibilityRole="link">
                <Text style={styles.link}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>App Version {Constants.expoConfig?.version || '1.0.0'}</Text>
        </View>
      </ScrollView>

      {ticketFor && <TicketSheet orderNumber={ticketFor.orderNumber} orders={orders || []} onClose={() => setTicketFor(null)} onCreated={load} />}
      {viewing && (
        <BottomSheet title={viewing.id} onClose={() => setViewing(null)}>
          {[
            ['Status', (TICKET_STATUS[viewing.status] || TICKET_STATUS.OPEN).label],
            ['Raised', dateText(viewing.createdAt)],
            ['Category', viewing.category],
            ['Order', viewing.orderId ? `#${viewing.orderId}` : ''],
            ['Subject', viewing.subject],
            ['Your message', viewing.message],
          ].filter(([, v]) => v).map(([label, value]) => (
            <View key={label}>
              <Text style={styles.hint}>{label}</Text>
              <Text style={styles.detail} selectable>{value}</Text>
            </View>
          ))}
          {!!viewing.photoUrl && <Image source={{ uri: config.apiBaseUrl.replace(/\/api$/, '') + viewing.photoUrl }} style={styles.photo} resizeMode="cover" accessibilityLabel="Photo you attached" />}
        </BottomSheet>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ob.bg },
  scroll: { padding: 16, paddingBottom: 96, gap: 24, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  h1: { fontSize: 24, lineHeight: 32, fontFamily: font.extrabold, color: ob.text },
  lead: { fontSize: 14, lineHeight: 20, fontFamily: font.regular, color: ob.muted, marginTop: 4, marginBottom: 16 },
  h2: { fontSize: 16, lineHeight: 22, fontFamily: font.bold, color: ob.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingLeft: 16, paddingRight: 4, borderRadius: 14, borderWidth: 1, borderColor: ob.border, backgroundColor: ob.surface },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, fontFamily: font.regular, color: ob.text, paddingVertical: 12 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  section: { gap: 12 },
  card: { backgroundColor: ob.bg, borderRadius: 16, borderWidth: 1, borderColor: ob.border, overflow: 'hidden', boxShadow: '0px 2px 8px rgba(23,25,35,0.05)' },
  cardTitle: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold, color: ob.text },
  hint: { fontSize: 12, lineHeight: 18, fontFamily: font.regular, color: ob.muted },
  link: { fontSize: 13, fontFamily: font.semibold, color: ob.red },
  empty: { alignItems: 'center', gap: 8, padding: 24, borderRadius: 16, backgroundColor: ob.surface },
  order: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: ob.surface },
  getHelp: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  getHelpText: { fontSize: 13, fontFamily: font.semibold, color: '#ffffff' },
  ai: { backgroundColor: ob.text, borderRadius: 18, padding: 16, gap: 12, borderTopWidth: 3, borderTopColor: ob.red },
  aiTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  aiIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: ob.red, alignItems: 'center', justifyContent: 'center' },
  aiTitle: { fontSize: 16, lineHeight: 22, fontFamily: font.bold, color: '#ffffff' },
  aiSmall: { fontSize: 12, lineHeight: 18, fontFamily: font.regular, color: '#C9CDD8' },
  aiText: { fontSize: 13, lineHeight: 20, fontFamily: font.regular, color: '#E6E8ED' },
  human: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  humanLink: { fontFamily: font.semibold, color: '#ffffff', textDecorationLine: 'underline' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  contact: { width: '48%', minHeight: 156, padding: 12, gap: 4 },
  contactIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: ob.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  faqCategory: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: ob.surface },
  faqRow: { borderTopWidth: 1, borderTopColor: ob.border, paddingHorizontal: 16 },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 12 },
  faqQ: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: font.medium, color: ob.text },
  faqA: { fontSize: 13, lineHeight: 20, fontFamily: font.regular, color: ob.muted, paddingBottom: 14 },
  more: { padding: 16, gap: 8 },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, minHeight: 64 },
  pill: { paddingHorizontal: 10, minHeight: 28, borderRadius: 14, justifyContent: 'center' },
  pillText: { fontSize: 12, fontFamily: font.semibold },
  detail: { fontSize: 14, lineHeight: 20, fontFamily: font.medium, color: ob.text },
  photo: { width: '100%', height: 200, borderRadius: 12, backgroundColor: ob.surface },
  footer: { alignItems: 'center', gap: 4, paddingTop: 16, borderTopWidth: 1, borderTopColor: ob.border },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
});
