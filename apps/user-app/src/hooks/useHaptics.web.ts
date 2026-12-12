// Web-compatible haptics (no-op)
export function useHaptics() {
  const noop = () => {};
  
  return {
    light: noop,
    medium: noop,
    heavy: noop,
    success: noop,
    warning: noop,
    error: noop,
    selection: noop,
  };
}

export const haptics = {
  buttonPress: noop,
  buttonPressHeavy: noop,
  toggleOn: noop,
  toggleOff: noop,
  addToCart: noop,
  orderPlaced: noop,
  paymentSuccess: noop,
  error: noop,
  warning: noop,
  tabSwitch: noop,
  back: noop,
  refresh: noop,
  longPress: noop,
};

function noop() {}