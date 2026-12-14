import { useState, useCallback, useEffect, useRef } from 'react';

const KEYBOARD = "Tap the search box and use your keyboard's microphone instead.";
const MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings and try again.',
  'service-not-allowed': `This browser doesn't allow voice search. ${KEYBOARD}`,
  network: 'This browser cannot reach its speech service. Try Chrome or Safari.',
  'no-speech': "We didn't hear anything. Tap the mic and try again.",
  'audio-capture': 'No microphone was found.',
};

/** Voice search in the browser. `error` is a sentence to show the customer. */
export function useVoiceSearch(onResult: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<any>(null);
  useEffect(() => () => active.current?.abort(), []);

  const startListening = useCallback(async () => {
    const w = window as any;
    const SpeechRecognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(`Voice search isn't supported in this browser. ${KEYBOARD}`);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) onResult(transcript.replace(/[.?!]+$/, ''));
    };
    recognition.onerror = (event: any) => {
      if (event.error !== 'aborted') setError(MESSAGES[event.error] || `Voice search failed. ${KEYBOARD}`);
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);
    try {
      setError(null);
      setIsListening(true);
      active.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setError(`Voice search could not start. ${KEYBOARD}`);
    }
  }, [onResult]);

  const stopListening = useCallback(async () => {
    active.current?.stop();
    setIsListening(false);
  }, []);

  return { isListening, error, startListening, stopListening };
}
