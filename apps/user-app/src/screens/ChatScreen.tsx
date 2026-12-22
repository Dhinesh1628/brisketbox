import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Image,
  ActivityIndicator,
  Keyboard,
  Platform,
} from 'react-native';
import { Send, Plus } from 'lucide-react-native';
import { theme } from '../theme';
import { assetUrl } from '../config';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';

interface BotProduct {
  id: string;
  name: string;
  price: number;
  image?: string;
  imageUrl?: string;
  unit?: string;
  category?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  suggestedReplies?: string[];
  products?: BotProduct[];
  note?: string;
}

const WELCOME: ChatMessage = {
  id: 'welcome',
  sender: 'bot',
  text: 'Hi, I am the BrisketBox assistant. Ask me what to cook, how much to order, or to add something to your cart.',
  suggestedReplies: ['Best mutton dish?', 'Dinner for 4 people', 'How do I cook surmai?'],
};

// Plain text from the assistant, with the **bold** markers it sometimes adds taken out.
const clean = (t: string) => t.replace(/\*\*/g, '').replace(/^\s*\*\s+/gm, '• ').replace(/\*/g, '');

export const ChatScreen: React.FC<{ onOpenCart: () => void }> = ({ onOpenCart }) => {
  const { items, subtotal, grandTotal, appliedCoupon, addItem, applyCoupon } = useCart();
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const scrollDown = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

  // Keep the typing bar above the keyboard. Android draws the app edge to edge, so the screen is not
  // resized when the keyboard opens: measure how much of this screen the keyboard covers and lift
  // the content by exactly that much.
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      containerRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        setKeyboardInset(Math.max(0, y + h - e.endCoordinates.screenY));
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      });
    });
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardInset(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // Runs what the assistant asked for, and reports only what really happened.
  const runAction = (action: any, products?: BotProduct[]): string | undefined => {
    if (!action) return undefined;
    if (action.type === 'ADD_TO_CART') {
      const prod = products?.find((p) => p.id === action.productId) || products?.[0];
      if (!prod) return undefined;
      const qty = Math.min(Math.max(Number(action.quantity) || 1, 1), 10);
      for (let i = 0; i < qty; i++) addItem(prod as any, action.selectedWeight || undefined);
      return `Added ${qty} x ${prod.name} to your cart`;
    }
    if (action.type === 'APPLY_COUPON' && action.code) {
      return applyCoupon(action.code) ? `Offer ${String(action.code).toUpperCase()} applied` : `Offer ${String(action.code).toUpperCase()} is not available for this cart`;
    }
    return undefined;
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { id: `u_${Date.now()}`, sender: 'user', text }]);
    setInput('');
    setLoading(true);
    scrollDown();
    try {
      const data = await api.chat(text, {
        itemsCount: items.length,
        items: items.map((i) => ({
          name: i.product.name,
          qty: i.quantity,
          weight: i.selectedWeight || '500g',
          price: i.unitPrice || i.product.price,
        })),
        subtotal,
        total: grandTotal,
        couponCode: appliedCoupon,
      });
      if (!data?.reply) throw new Error('empty');
      const note = runAction(data.action, data.products);
      setMessages((m) => [
        ...m,
        { id: `b_${Date.now()}`, sender: 'bot', text: clean(String(data.reply)), suggestedReplies: data.suggestedReplies, products: data.products, note },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        { id: `e_${Date.now()}`, sender: 'bot', text: 'Sorry, I could not answer just now. Please try again in a moment.' },
      ]);
    } finally {
      setLoading(false);
      scrollDown();
    }
  };

  return (
    <View ref={containerRef} style={[styles.container, { paddingBottom: keyboardInset }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" onContentSizeChange={scrollDown}>
        {messages.map((m) => (
          <View key={m.id} style={m.sender === 'user' ? styles.rowUser : styles.rowBot}>
            <View style={[styles.bubble, m.sender === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
              <Text style={m.sender === 'user' ? styles.textUser : styles.textBot}>{m.text}</Text>
            </View>

            {!!m.note && (
              <Pressable style={styles.note} onPress={onOpenCart} accessibilityRole="button" accessibilityLabel={`${m.note}. View cart`}>
                <Text style={styles.noteText}>{m.note}. View cart</Text>
              </Pressable>
            )}

            {m.products?.slice(0, 4).map((p) => (
              <View key={p.id} style={styles.productRow}>
                <Image source={{ uri: assetUrl(p.imageUrl || p.image) }} style={styles.productImg} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.productName} numberOfLines={2}>{p.name}</Text>
                  <Text style={styles.productPrice}>₹{p.price}{p.unit ? ` • ${p.unit}` : ''}</Text>
                </View>
                <Pressable style={styles.addBtn} onPress={() => { addItem(p as any); setMessages((x) => [...x, { id: `n_${Date.now()}`, sender: 'bot', text: `Added ${p.name} to your cart.` }]); scrollDown(); }} accessibilityRole="button" accessibilityLabel={`Add ${p.name} to cart`}>
                  <Plus size={14} color="#ffffff" strokeWidth={3} />
                  <Text style={styles.addText}>Add</Text>
                </Pressable>
              </View>
            ))}

            {!!m.suggestedReplies?.length && (
              <View style={styles.chips}>
                {m.suggestedReplies.slice(0, 4).map((s) => (
                  <Pressable key={s} style={styles.chip} onPress={() => send(s)} accessibilityRole="button" accessibilityLabel={s}>
                    <Text style={styles.chipText}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ))}
        {loading && (
          <View style={styles.rowBot}>
            <View style={[styles.bubble, styles.bubbleBot]}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
            </View>
          </View>
        )}
      </ScrollView>

      <Text style={styles.disclosure}>Answers come from an AI assistant and can be wrong. Check the product page for details.</Text>
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask about cuts, dishes or your order"
          placeholderTextColor={theme.colors.textMuted}
          onSubmitEditing={() => send()}
          returnKeyType="send"
          maxLength={500}
        />
        <Pressable style={[styles.sendBtn, (!input.trim() || loading) && { opacity: 0.5 }]} onPress={() => send()} disabled={!input.trim() || loading} accessibilityRole="button" accessibilityLabel="Send">
          <Send size={18} color="#ffffff" />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  list: { padding: theme.spacing.md, gap: 10, paddingBottom: 16 },
  rowBot: { alignItems: 'flex-start', gap: 8 },
  rowUser: { alignItems: 'flex-end' },
  bubble: { maxWidth: '86%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  bubbleBot: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderTopLeftRadius: 4 },
  bubbleUser: { backgroundColor: theme.colors.primary, borderTopRightRadius: 4 },
  textBot: { fontSize: 15, lineHeight: 22, color: theme.colors.navy },
  textUser: { fontSize: 15, lineHeight: 22, color: '#ffffff' },
  note: { minHeight: 44, justifyContent: 'center', backgroundColor: theme.colors.emeraldLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  noteText: { fontSize: 13, color: '#15803d', fontWeight: theme.typography.weightSemi },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 12,
    padding: 8,
    alignSelf: 'stretch',
  },
  productImg: { width: 52, height: 52, borderRadius: 8, backgroundColor: theme.colors.surfaceSubtle },
  productName: { fontSize: 14, fontWeight: theme.typography.weightSemi, color: theme.colors.navy },
  productPrice: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
  addBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.colors.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  addText: { color: '#ffffff', fontSize: 13, fontWeight: theme.typography.weightBold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.primary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: theme.colors.surface },
  chipText: { fontSize: 13, color: theme.colors.primary, fontWeight: theme.typography.weightSemi },
  disclosure: { fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', paddingHorizontal: 16, paddingTop: 6 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.border },
  input: { flex: 1, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: theme.colors.navy, backgroundColor: theme.colors.bg },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
});
