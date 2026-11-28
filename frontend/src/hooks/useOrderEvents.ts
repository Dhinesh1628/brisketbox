import { useEffect, useRef } from 'react';

interface UseOrderEventsOptions {
  onEvent?: (event: { type: string; data: any }) => void;
  onOrderUpdate?: () => void;
  enabled?: boolean;
}

/**
 * Live order events are opt-in via VITE_ENABLE_SSE=true.
 * On Vercel serverless each /api/events stream lives in one short-lived function instance,
 * so events broadcast from other instances never arrive while every open tab keeps a
 * billed function invocation running. There, the 15s visibility-aware polling in each page
 * is the real update mechanism. Enable this only on a long-running Node server.
 */
const SSE_ENABLED = import.meta.env.VITE_ENABLE_SSE === 'true';

const MIN_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

/**
 * useOrderEvents: SSE order event consumer with fetch-based streaming
 * (native EventSource cannot send Authorization headers).
 * Callbacks are held in refs so re-renders never tear down the connection.
 * Reconnects with exponential backoff on errors and on server-closed streams.
 */
export function useOrderEvents({ onEvent, onOrderUpdate, enabled = true }: UseOrderEventsOptions = {}) {
  const onEventRef = useRef(onEvent);
  const onOrderUpdateRef = useRef(onOrderUpdate);
  onEventRef.current = onEvent;
  onOrderUpdateRef.current = onOrderUpdate;

  useEffect(() => {
    if (!enabled || !SSE_ENABLED) return;

    let active = true;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;
    let retryMs = MIN_RETRY_MS;
    const controller = new AbortController();

    const scheduleReconnect = () => {
      if (!active) return;
      retryTimeout = setTimeout(connectSSE, retryMs);
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    };

    const connectSSE = async () => {
      if (!active) return;
      const token = localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
      if (!token) return;

      try {
        const response = await fetch('/api/events', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE HTTP error: ${response.status}`);
        }

        retryMs = MIN_RETRY_MS; // connected: reset backoff
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const chunk of parts) {
            let eventType = 'message';
            let dataStr = '';
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event: ')) eventType = line.slice(7).trim();
              else if (line.startsWith('data: ')) dataStr = line.slice(6).trim();
            }
            if (!dataStr) continue;

            try {
              const parsed = JSON.parse(dataStr);
              onEventRef.current?.({ type: eventType, data: parsed });
              if (eventType.startsWith('order.')) {
                onOrderUpdateRef.current?.();
              }
            } catch {
              // Ignore non-JSON or heartbeat chunks
            }
          }
        }
        // Stream closed by server (e.g. function timeout): reconnect.
        scheduleReconnect();
      } catch (err: any) {
        if (err?.name !== 'AbortError') scheduleReconnect();
      }
    };

    connectSSE();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(retryTimeout);
    };
  }, [enabled]);
}
