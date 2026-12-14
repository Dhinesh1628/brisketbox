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
export function useVoiceSearch(onResult: (text: string, final?: boolean) => void) {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<any>(null);
  // Some browsers start "listening" and then never answer, so give up after a while.
  const silence = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => { clearTimeout(silence.current); active.current?.abort(); }, []);

  const startListening = useCallback(async () => {
    const w = window as any;
    const SpeechRecognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(`Voice search isn't supported in this browser. ${KEYBOARD}`);
      return;
    }
    active.current?.abort();
    const recognition = new SpeechRecognition();
    // Events from an earlier try must not change what this one shows.
    const current = () => active.current === recognition;
    const finish = (message?: string) => {
      if (!current()) return;
      clearTimeout(silence.current);
      setIsListening(false);
      if (message) setError(message);
    };
    const wait = () => {
      clearTimeout(silence.current);
      silence.current = setTimeout(() => {
        finish(`No words came through. Check your microphone, or try Google Chrome. ${KEYBOARD}`);
        recognition.abort();
      }, 8000);
    };
    recognition.lang = 'en-IN';
    recognition.interimResults = true; // words appear while the customer is still speaking
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results as ArrayLike<any>, (r) => r[0].transcript).join('').trim();
      if (!current() || !transcript) return;
      onResult(transcript.replace(/[.?!]+$/, ''), !!event.results[event.results.length - 1].isFinal);
      wait();
    };
    recognition.onerror = (event: any) => {
      finish(event.error === 'aborted' ? undefined : MESSAGES[event.error] || `Voice search failed. ${KEYBOARD}`);
    };
    recognition.onend = () => finish();
    try {
      setError(null);
      setIsListening(true);
      active.current = recognition;
      recognition.start();
      wait();
    } catch {
      finish(`Voice search could not start. ${KEYBOARD}`);
    }
  }, [onResult]);

  const stopListening = useCallback(async () => {
    clearTimeout(silence.current);
    active.current?.stop();
    setIsListening(false);
  }, []);

  // The browser writes words as they are spoken, so there is no waiting step.
  return { isListening, isWorking: false, error, startListening, stopListening };
}
