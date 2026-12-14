import { useState, useCallback, useEffect, useRef } from 'react';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { api } from '../services/api';

const MAX_MS = 6000; // a search is a few words
const KEYBOARD = "You can also use your keyboard's microphone.";

/**
 * Voice search on iPhone and Android: records a short clip and the server turns it into text.
 * `error` is a sentence to show the customer.
 */
export function useVoiceSearch(onResult: (text: string, final?: boolean) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isListening, setIsListening] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recording = useRef(false);
  const result = useRef(onResult);
  useEffect(() => { result.current = onResult; }, [onResult]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const stopListening = useCallback(async () => {
    if (!recording.current) return;
    recording.current = false;
    clearTimeout(timer.current);
    setIsListening(false);
    setIsWorking(true);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri) throw new Error('Nothing was recorded.');
      const clip = new File(recorder.uri);
      const { text } = await api.transcribe(`data:audio/m4a;base64,${await clip.base64()}`);
      try { clip.delete(); } catch {}
      if (text) result.current(text, true);
      else setError(`We didn't catch that. Tap the mic and try again. ${KEYBOARD}`);
    } catch (e: any) {
      setError(e?.message || `Voice search failed. ${KEYBOARD}`);
    } finally {
      setIsWorking(false);
    }
  }, [recorder]);

  const startListening = useCallback(async () => {
    if (recording.current) return;
    setError(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError(`Allow the microphone for BrisketBox in your phone's settings. ${KEYBOARD}`);
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      setIsListening(true);
      timer.current = setTimeout(() => { stopListening(); }, MAX_MS);
    } catch {
      setError(`Voice search could not start. ${KEYBOARD}`);
    }
  }, [recorder, stopListening]);

  return { isListening, isWorking, error, startListening, stopListening };
}
