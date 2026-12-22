import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Download, X } from 'lucide-react-native';
import { buildInvoiceHtml, getOrderDeliveryPin } from '@brisketbox/shared';
import { BUSINESS_ADDRESS, GSTIN, LEGAL_NAME } from '../config/support';
import { Banner } from './account/ui';
import { ob, font } from '../config/onboardingTheme';

/** The tax invoice for an order, shown on screen and saved or shared as a PDF. Built on the phone from the order. */
export function InvoiceSheet({ order, onClose }: { order: any; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // one page to read on the phone, and a paper-sized one for the PDF
  const { html, pdfHtml } = useMemo(() => {
    const ctx = { supportEmail: '', legalName: LEGAL_NAME, address: BUSINESS_ADDRESS, gstin: GSTIN, fssaiLicense: '', pin: order.deliveryPin || getOrderDeliveryPin(order), printButton: false };
    return { html: buildInvoiceHtml(order, { ...ctx, compact: true }), pdfHtml: buildInvoiceHtml(order, ctx) };
  }, [order]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      if (Platform.OS === 'web') {
        await Print.printAsync({ html: pdfHtml });
      } else {
        const { uri } = await Print.printToFileAsync({ html: pdfHtml });
        if (!(await Sharing.isAvailableAsync())) throw new Error('Saving is not available on this phone.');
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Invoice ${order.orderNumber || order.id}` });
      }
    } catch (err: any) {
      setError(err?.message || 'Could not create the invoice file. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.head}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">Invoice #{order.orderNumber || order.id}</Text>
          <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close invoice">
            <X size={22} color={ob.text} />
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          {Platform.OS === 'web'
            ? React.createElement('iframe', { srcDoc: html, title: 'Invoice', style: { border: 0, width: '100%', height: '100%' } })
            : <WebView originWhitelist={['*']} source={{ html }} startInLoadingState renderLoading={() => <ActivityIndicator color={ob.red} style={StyleSheet.absoluteFill} />} />}
        </View>
        {!!error && <View style={{ padding: 12 }}><Banner tone="error" text={error} /></View>}
        <Pressable style={({ pressed }) => [styles.save, busy && { opacity: 0.6 }, pressed && { opacity: 0.85 }]} onPress={save} disabled={busy} accessibilityRole="button" accessibilityLabel="Save or share as PDF">
          {busy ? <ActivityIndicator color="#ffffff" /> : <><Download size={18} color="#ffffff" /><Text style={styles.saveText}>Save or share as PDF</Text></>}
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ob.bg },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, borderBottomWidth: 1, borderBottomColor: ob.border },
  title: { flex: 1, fontSize: 16, fontFamily: font.bold, color: ob.text },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  save: { minHeight: 52, margin: 12, borderRadius: 12, backgroundColor: ob.red, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  saveText: { fontSize: 14, fontFamily: font.semibold, color: '#ffffff' },
});
