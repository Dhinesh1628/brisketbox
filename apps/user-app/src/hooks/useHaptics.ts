import * as Haptics from 'expo-haptics';

export function useHaptics() {
  const impact = (style: 'light' | 'medium' | 'heavy' = 'light') => {
    (Haptics as any).impactAsync(style);
  };

  const notify = (type: 'success' | 'warning' | 'error' = 'success') => {
    (Haptics as any).notificationAsync(type);
  };

  const selection = () => {
    (Haptics as any).selectionAsync();
  };

  return {
    light: () => impact('light'),
    medium: () => impact('medium'),
    heavy: () => impact('heavy'),
    success: () => notify('success'),
    warning: () => notify('warning'),
    error: () => notify('error'),
    selection,
  };
}

// Predefined haptic patterns for common actions
export const haptics = {
  // Button presses
  buttonPress: () => (Haptics as any).impactAsync('light'),
  buttonPressHeavy: () => (Haptics as any).impactAsync('heavy'),
  
  // Toggle switches
  toggleOn: () => (Haptics as any).impactAsync('medium'),
  toggleOff: () => (Haptics as any).impactAsync('light'),
  
  // Success actions
  addToCart: () => (Haptics as any).notificationAsync('success'),
  orderPlaced: () => (Haptics as any).notificationAsync('success'),
  paymentSuccess: () => (Haptics as any).notificationAsync('success'),
  
  // Error/warning
  error: () => (Haptics as any).notificationAsync('error'),
  warning: () => (Haptics as any).notificationAsync('warning'),
  
  // Navigation
  tabSwitch: () => (Haptics as any).selectionAsync(),
  back: () => (Haptics as any).impactAsync('light'),
  
  // Pull to refresh
  refresh: () => (Haptics as any).impactAsync('medium'),
  
  // Long press
  longPress: () => (Haptics as any).impactAsync('heavy'),
};