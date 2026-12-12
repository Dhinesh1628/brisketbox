import { useState, useCallback, useEffect } from 'react';
import Voice, { SpeechRecognizedEvent, SpeechResultsEvent } from '@react-native-community/voice';
import * as Haptics from 'expo-haptics';

export function useVoiceSearch(onResult: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Voice.onSpeechStart = () => {
      setIsListening(true);
      setError(null);
      (Haptics as any).impactAsync('light');
    };
    Voice.onSpeechEnd = () => {
      setIsListening(false);
    };
    Voice.onSpeechResults = (e: SpeechResultsEvent) => {
      if (e.value && e.value.length > 0) {
        onResult(e.value[0]);
      }
    };
    Voice.onSpeechError = (e: any) => {
      setError(e.error?.message || 'Voice recognition failed');
      setIsListening(false);
      (Haptics as any).impactAsync('heavy');
    };

    return () => {
      Voice.destroy().catch(() => {});
    };
  }, [onResult]);

  const startListening = useCallback(async () => {
    try {
      await Voice.start('en-IN');
    } catch (err) {
      setError('Failed to start voice recognition');
    }
  }, []);

  const stopListening = useCallback(async () => {
    try {
      await Voice.stop();
    } catch (err) {
      // ignore
    }
  }, []);

  const cancelListening = useCallback(async () => {
    try {
      await Voice.cancel();
      setIsListening(false);
    } catch (err) {
      // ignore
    }
  }, []);

  return {
    isListening,
    error,
    startListening,
    stopListening,
    cancelListening,
  };
}