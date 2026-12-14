/**
 * Voice search: turns a short recording into text with Groq's Whisper (same GROQ_API_KEY as the chat
 * assistant; SPEECH_MODEL overrides the model). The recording is only forwarded, never stored.
 */
const GROQ_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const EXTENSIONS = { 'audio/m4a': 'm4a', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/webm': 'webm', 'audio/wav': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg' };
export const MAX_AUDIO_CHARS = 1_500_000; // about 1 MB of audio, far more than a spoken search

let injectedFetch = null;
/** Tests pass a fake fetch; pass null to go back to the real one. */
export function __setSpeechFetchForTests(fake) {
  injectedFetch = fake;
}

export const speechEnabled = () => Boolean(injectedFetch || (process.env.NODE_ENV !== 'test' && process.env.GROQ_API_KEY));

/** @param {string} dataUri a base64 audio data URI. Returns null when it is not one we accept. */
export function parseAudio(dataUri) {
  const match = /^data:(audio\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+=*)$/.exec(String(dataUri || ''));
  if (!match || !EXTENSIONS[match[1]]) return null;
  return { type: match[1], extension: EXTENSIONS[match[1]], bytes: Buffer.from(match[2], 'base64') };
}

export async function transcribe({ type, extension, bytes }) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), `search.${extension}`);
  form.append('model', process.env.SPEECH_MODEL || 'whisper-large-v3-turbo');
  form.append('language', 'en');
  // Words Whisper should expect from a meat and seafood shop.
  form.append('prompt', 'Grocery search: chicken, mutton, seer fish, pomfret, prawns, eggs, curry cut, boneless, keema, combos.');
  const res = await (injectedFetch || fetch)(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY || 'test'}` },
    body: form,
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) throw new Error(`groq http ${res.status}`);
  const data = await res.json();
  return String(data?.text || '').trim().replace(/[.?!]+$/, '');
}
