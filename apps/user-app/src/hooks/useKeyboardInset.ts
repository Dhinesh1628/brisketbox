import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// How tall the on-screen keyboard is, for screens that fill the whole window. Android draws the app
// edge to edge, so the screen is not resized when the keyboard opens; add this as bottom padding.
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setInset(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setInset(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return inset;
}
