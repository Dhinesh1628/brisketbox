import { useState, useCallback, useEffect, useRef } from 'react';
import { NativeModules } from 'react-native';
import Voice, { SpeechResultsEvent } from '@react-native-community/voice';

// The speech module is only there in a custom app build; Expo Go does not include it.
const available = !!NativeModules.Voice;
const KEYBOARD = 'Tap the microphone on your keyboard and say what you want.';

/** Voice search on the phone. `error` is a sentence to show the customer. */
export function useVoiceSearch(onResult: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = useRef(onResult);
  useEffect(() => { result.current = onResult; }, [onResult]);

  useEffect(() => {
    if (!available) return;
    Voice.onSpeechEnd = () => setIsListening(false);
    Voice.onSpeechResults = (e: SpeechResultsEvent) => {
      if (e.value?.[0]) result.current(e.value[0]);
    };
    Voice.onSpeechError = () => {
      setIsListening(false);
      setError(`We couldn't hear that. Try again, or use your keyboard's microphone.`);
    };
    return () => { Voice.destroy().then(Voice.removeAllListeners).catch(() => {}); };
  }, []);

  const startListening = useCallback(async () => {
    if (!available) {
      setError(KEYBOARD);
      return;
    }
    try {
      setError(null);
      setIsListening(true);
      await Voice.start('en-IN');
    } catch {
      setIsListening(false);
      setError(`Voice search could not start. ${KEYBOARD}`);
    }
  }, []);

  const stopListening = useCallback(async () => {
    setIsListening(false);
    if (available) await Voice.stop().catch(() => {});
  }, []);

  return { isListening, error, startListening, stopListening };
}
