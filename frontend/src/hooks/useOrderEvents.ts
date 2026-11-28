import { useEffect, useRef } from 'react';

interface UseOrderEventsOptions {
  onEvent?: (event: { type: string; data: any }) => void;
  onOrderUpdate?: () => void;
  enabled?: boolean;
}

/**
 * useOrderEvents: Real-time SSE order event consumer with fetch-based streaming.
 * Uses fetch streaming because native EventSource cannot send Authorization headers.
 * Automatically reconnects when dropped, triggers data reloads on order events,
 * and leaves the 15s visibility-aware polling as an ironclad fallback.
 */
export function useOrderEvents({ onEvent, onOrderUpdate, enabled = true }: UseOrderEventsOptions = {}) {
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    if (!enabled) return;

    let retryTimeout: any;

    const connectSSE = async () => {
      const token = localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
      if (!token) return;

      abortControllerRef.current = new AbortController();

      try {
        const response = await fetch('/api/events', {
          headers: {
            Authorization: `Bearer ${token}`
          },
          signal: abortControllerRef.current.signal
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE HTTP error: ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (isMountedRef.current) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const chunk of parts) {
            const lines = chunk.split('\n');
            let eventType = 'message';
            let dataStr = '';

            for (const line of lines) {
              if (line.startsWith('event: ')) {
                eventType = line.slice(7).trim();
              } else if (line.startsWith('data: ')) {
                dataStr = line.slice(6).trim();
              }
            }

            if (dataStr) {
              try {
                const parsed = JSON.parse(dataStr);
                onEvent?.({ type: eventType, data: parsed });
                if (
                  eventType.startsWith('order.') ||
                  eventType === 'order.status_changed' ||
                  eventType === 'order.created' ||
                  eventType === 'order.assigned'
                ) {
                  onOrderUpdate?.();
                }
              } catch {
                // Ignore non-JSON or heartbeat chunks
              }
            }
          }
        }
      } catch (err: any) {
        if (err.name !== 'AbortError' && isMountedRef.current) {
          // Auto-reconnect after 5 seconds on connection drops or serverless timeouts
          retryTimeout = setTimeout(() => {
            if (isMountedRef.current) {
              connectSSE();
            }
          }, 5000);
        }
      }
    };

    connectSSE();

    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      clearTimeout(retryTimeout);
    };
  }, [enabled, onEvent, onOrderUpdate]);
}
