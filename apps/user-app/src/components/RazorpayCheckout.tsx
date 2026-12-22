import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, Platform, SafeAreaView } from 'react-native';
import { WebView } from 'react-native-webview';
import { X, FlaskConical, ShieldCheck } from 'lucide-react-native';
import { theme } from '../theme';

export interface RazorpayResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface Props {
  visible: boolean;
  keyId: string;
  razorpayOrderId: string;
  amountInPaise: number;
  customer: { name?: string; email?: string; contact?: string };
  onSuccess: (r: RazorpayResult) => void;
  onDismiss: (reason?: string) => void;
}

/** Razorpay test keys start with rzp_test_. Payments made with them move no real money. */
export const isTestKey = (keyId: string) => /^rzp_test_/i.test(keyId || '');

// The page Razorpay's own checkout runs in. It reports back through postMessage (web) or the
// React Native bridge (phone), and never sees anything but the order that the server created.
const checkoutHtml = (p: Pick<Props, 'keyId' | 'razorpayOrderId' | 'amountInPaise' | 'customer'>) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0D0E11;display:flex;align-items:center;justify-content:center;height:100vh;color:#A8ACB3}</style>
</head><body><div id="m">Opening secure checkout...</div>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
function send(o){var s=JSON.stringify(o);if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(s);}else{window.parent.postMessage(s,window.origin);}}
window.onload=function(){
  if(!window.Razorpay){send({type:'error',message:'Could not load the payment page. Check your connection.'});return;}
  var rzp=new Razorpay({
    key:${JSON.stringify(p.keyId)},
    order_id:${JSON.stringify(p.razorpayOrderId)},
    amount:${Number(p.amountInPaise) || 0},
    currency:'INR',
    name:'BrisketBox',
    description:'Your order',
    prefill:${JSON.stringify({ name: p.customer.name || '', email: p.customer.email || '', contact: p.customer.contact || '' })},
    theme:{color:'#d11243'},
    handler:function(r){send({type:'success',payload:r});},
    modal:{ondismiss:function(){send({type:'dismiss'});}}
  });
  rzp.on('payment.failed',function(e){send({type:'failed',message:(e&&e.error&&e.error.description)||'Payment failed'});});
  rzp.open();
};
</script></body></html>`;

export const RazorpayCheckout: React.FC<Props> = (props) => {
  const { visible, keyId, onSuccess, onDismiss } = props;
  const test = isTestKey(keyId);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const handleMessage = (raw: string) => {
    let msg: any;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'success' && msg.payload?.razorpay_payment_id) onSuccess(msg.payload);
    else if (msg.type === 'dismiss') onDismiss('Payment cancelled.');
    else if (msg.type === 'failed' || msg.type === 'error') onDismiss(msg.message || 'Payment failed.');
  };

  // In a browser the checkout runs in an iframe and talks back with window messages.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (!iframeRef.current?.contentWindow || e.source !== iframeRef.current.contentWindow) return;
      if (typeof e.data === 'string') handleMessage(e.data);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  });

  const html = checkoutHtml(props);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => onDismiss('Payment cancelled.')}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pay online</Text>
            <View style={styles.secureRow}>
              <ShieldCheck size={13} color="#15803d" />
              <Text style={styles.secure}>Secure payment by Razorpay</Text>
            </View>
          </View>
          <Pressable onPress={() => onDismiss('Payment cancelled.')} style={styles.close} accessibilityRole="button" accessibilityLabel="Cancel payment">
            <X size={18} color={theme.colors.textMuted} />
          </Pressable>
        </View>

        {test && (
          <View style={styles.testBanner}>
            <FlaskConical size={16} color="#92400e" />
            <Text style={styles.testText}>
              TEST MODE: no real money is charged. Use card 4111 1111 1111 1111, any future expiry, any CVV, any OTP.
            </Text>
          </View>
        )}

        <View style={{ flex: 1 }}>
          {Platform.OS === 'web' ? (
            // @ts-ignore: iframe exists only in the browser build
            <iframe ref={iframeRef} title="Razorpay checkout" srcDoc={html} style={{ border: 0, width: '100%', height: '100%' }} />
          ) : (
            <WebView
              originWhitelist={['*']}
              source={{ html, baseUrl: 'https://brisketbox.vercel.app' }}
              onMessage={(e) => handleMessage(e.nativeEvent.data)}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  title: { fontSize: 18, fontWeight: theme.typography.weightBold, color: theme.colors.navy },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  secure: { fontSize: 12, color: '#15803d' },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  testBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#fef3c7', paddingHorizontal: 14, paddingVertical: 10 },
  testText: { flex: 1, fontSize: 13, color: '#92400e', lineHeight: 18 },
});
