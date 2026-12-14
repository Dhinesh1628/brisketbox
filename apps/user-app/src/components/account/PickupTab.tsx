import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ui } from './ui';
import { SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY } from '../../config/support';
import { ob, font } from '../../config/onboardingTheme';

const SLOTS = ['Morning (8 AM – 11 AM)', 'Afternoon (2 PM – 5 PM)', 'Evening (6 PM – 9 PM)'];

// The server has no pickup booking yet, so the request goes to support as a message they can see.
export function PickupTab() {
  const [slot, setSlot] = useState(SLOTS[0]);
  const message = `Hi BrisketBox, please collect my cold box. Preferred time: ${slot}.`;
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={[ui.card, styles.card]}>
        <Text style={styles.title} accessibilityRole="header">Return your cold box</Text>
        <Text style={styles.text}>Pick a time that suits you and send the request to our support team. They will confirm the pickup and your deposit refund.</Text>
        {SLOTS.map((s) => (
          <Pressable key={s} style={[styles.slot, slot === s && styles.slotOn]} onPress={() => setSlot(s)} accessibilityRole="radio" accessibilityState={{ checked: slot === s }}>
            <Text style={[styles.slotText, slot === s && { color: ob.redText }]}>{s}</Text>
          </Pressable>
        ))}
        <Button label="Send request on WhatsApp" onPress={() => { Linking.openURL(`https://wa.me/${SUPPORT_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`).catch(() => {}); }} />
        <Button label={`Call ${SUPPORT_PHONE_DISPLAY}`} kind="ghost" onPress={() => { Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {}); }} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 96, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  card: { padding: 16, gap: 8 },
  title: { fontSize: 16, lineHeight: 22, fontFamily: font.bold, color: ob.text },
  text: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted, marginBottom: 4 },
  slot: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: ob.border, justifyContent: 'center', paddingHorizontal: 16 },
  slotOn: { borderColor: ob.red, backgroundColor: '#FFF1F3' },
  slotText: { fontSize: 14, fontFamily: font.medium, color: ob.text },
});
