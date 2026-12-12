import { Platform } from 'react-native';

export interface NotificationData {
  orderId?: string;
  type: 'order_confirmed' | 'order_packed' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'group_invite' | 'promo';
  title: string;
  body: string;
  data?: Record<string, any>;
}

let notificationListener: (() => void) | null = null;
let responseListener: (() => void) | null = null;

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS !== 'web') return null;
  
  if (!('Notification' in window)) {
    console.log('This browser does not support notifications');
    return null;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    console.log('Notification permission denied');
    return null;
  }

  // For web, we can't get a real Expo push token
  // In production, you'd use Web Push API with VAPID keys
  const token = 'web-push-token-' + Date.now();
  return token;
}

export function setupNotificationListeners(
  onNotification: (notification: any) => void,
  onResponse: (response: any) => void
) {
  if (Platform.OS !== 'web') {
    return () => {};
  }

  // Web Push API would go here
  // For now, return empty cleanup
  return () => {
    notificationListener?.();
    responseListener?.();
  };
}

export async function sendLocalNotification(data: NotificationData) {
  if (Platform.OS !== 'web') return;
  
  if (Notification.permission === 'granted') {
    new Notification(data.title, {
      body: data.body,
      icon: '/favicon.png',
      data: data.data,
    });
  }
}

export async function scheduleOrderNotifications(orderId: string, deliverySlot: string) {
  // Web: use setTimeout for demo
  const deliveryTime = new Date(deliverySlot);
  const reminderTime = new Date(deliveryTime.getTime() - 30 * 60 * 1000);
  const delay = reminderTime.getTime() - Date.now();
  
  if (delay > 0) {
    setTimeout(() => {
      sendLocalNotification({
        type: 'out_for_delivery',
        orderId,
        title: 'Delivery Coming Soon',
        body: `Your BrisketBox order #${orderId} will arrive in 30 minutes.`,
      });
    }, delay);
  }
}

export async function cancelOrderNotifications(orderId: string) {
  // Not easily cancellable with setTimeout, would need a tracking system
}

export function handleNotificationResponse(response: any) {
  const data = response.data ?? {};
  
  switch (data.type) {
    case 'order_confirmed':
    case 'order_packed':
    case 'out_for_delivery':
    case 'delivered':
      return { screen: 'OrderTracking', params: { orderId: data.orderId } };
    case 'group_invite':
      return { screen: 'GroupOrders', params: { groupCode: data.groupCode } };
    case 'promo':
      return { screen: 'Home', params: { promoCode: data.promoCode } };
    default:
      return { screen: 'Home' };
  }
}

export async function setupNotificationCategories() {
  // No-op on web
}

export async function getBadgeCount(): Promise<number> {
  return 0;
}

export async function setBadgeCount(count: number) {
  // No-op on web
}

export async function clearAllNotifications() {
  // No-op on web
}