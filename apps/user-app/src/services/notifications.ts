import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface NotificationData {
  orderId?: string;
  type: 'order_confirmed' | 'order_packed' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'group_invite' | 'promo';
  title: string;
  body: string;
  data?: Record<string, any>;
}

let notificationListener: Notifications.Subscription | null = null;
let responseListener: Notifications.Subscription | null = null;

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    console.log('Must use physical device for push notifications');
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: true,
      },
    });
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Failed to get push token for push notification!');
    return null;
  }

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    
    // TODO: Send token to backend when API is ready
    // await api.registerPushToken(token);
    
    return token;
  } catch (err) {
    console.log('Error getting push token:', err);
    return null;
  }
}

export function setupNotificationListeners(
  onNotification: (notification: Notifications.Notification) => void,
  onResponse: (response: Notifications.NotificationResponse) => void
) {
  // Remove existing listeners
  if (notificationListener) notificationListener.remove();
  if (responseListener) responseListener.remove();

  notificationListener = Notifications.addNotificationReceivedListener(onNotification);
  responseListener = Notifications.addNotificationResponseReceivedListener(onResponse);

  return () => {
    notificationListener?.remove();
    responseListener?.remove();
  };
}

export async function sendLocalNotification(data: NotificationData) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: data.title,
      body: data.body,
      data: { ...data.data, type: data.type, orderId: data.orderId },
      sound: true,
      badge: 1,
      categoryIdentifier: data.type,
    },
    trigger: null, // immediate
  });
}

export async function scheduleOrderNotifications(orderId: string, deliverySlot: string) {
  // Schedule reminder 30 min before delivery
  const deliveryTime = new Date(deliverySlot);
  const reminderTime = new Date(deliveryTime.getTime() - 30 * 60 * 1000);
  
  if (reminderTime > new Date()) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Delivery Coming Soon',
        body: `Your BrisketBox order #${orderId} will arrive in 30 minutes.`,
        data: { type: 'out_for_delivery', orderId },
        sound: true,
      },
      trigger: { date: reminderTime, channelId: 'default' },
    });
  }
}

export async function cancelOrderNotifications(orderId: string) {
  // Cancel all scheduled notifications for this order
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const notification of scheduled) {
    if (notification.content.data?.orderId === orderId) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }
}

export function handleNotificationResponse(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data ?? {};
  
  // Deep link handling based on notification type
  switch (data.type) {
    case 'order_confirmed':
    case 'order_packed':
    case 'out_for_delivery':
    case 'delivered':
      // Navigate to order tracking
      return { screen: 'OrderTracking', params: { orderId: data.orderId } };
    case 'group_invite':
      // Navigate to group orders
      return { screen: 'GroupOrders', params: { groupCode: data.groupCode } };
    case 'promo':
      // Navigate to home with promo
      return { screen: 'Home', params: { promoCode: data.promoCode } };
    default:
      return { screen: 'Home' };
  }
}

// Notification categories for iOS (actions)
export async function setupNotificationCategories() {
  await Notifications.setNotificationCategoryAsync('order_update', [
    {
      identifier: 'VIEW_ORDER',
      buttonTitle: 'View Order',
      options: { isAuthenticationRequired: false },
    },
    {
      identifier: 'DISMISS',
      buttonTitle: 'Dismiss',
      options: { isDestructive: true },
    },
  ]);
  
  await Notifications.setNotificationCategoryAsync('delivery', [
    {
      identifier: 'TRACK',
      buttonTitle: 'Track Rider',
      options: { isAuthenticationRequired: false },
    },
    {
      identifier: 'CALL_RIDER',
      buttonTitle: 'Call Rider',
      options: { isAuthenticationRequired: false },
    },
  ]);
}

export async function getBadgeCount(): Promise<number> {
  return Notifications.getBadgeCountAsync();
}

export async function setBadgeCount(count: number) {
  return Notifications.setBadgeCountAsync(count);
}

export async function clearAllNotifications() {
  await Notifications.dismissAllNotificationsAsync();
  await Notifications.setBadgeCountAsync(0);
}