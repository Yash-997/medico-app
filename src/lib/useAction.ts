import { useCallback, useRef, useState } from 'react';
import { useToast } from '../components/ui';
import { userMessage } from './errors';

const TIMEOUT_MS = 15_000;

/**
 * Runs a Firebase write with a busy flag, a toast on success and the real error on failure.
 * Realtime Database waits for the server before confirming, so a long wait is reported plainly.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts: { success?: string; onDone?: (v: T) => void; onError?: (msg: string) => void } = {}) => {
      if (running.current) return; // ignore double taps
      running.current = true;
      setBusy(true);
      try {
        const v = await Promise.race([
          fn(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
        ]);
        if (opts.success) toast(opts.success);
        opts.onDone?.(v);
      } catch (e) {
        const msg =
          e instanceof Error && e.message === 'timeout'
            ? "No reply from the server. Check your internet; the change will be sent when you're back online."
            : userMessage(e);
        if (opts.onError) opts.onError(msg);
        else toast(msg, 'bad');
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, busy };
}
