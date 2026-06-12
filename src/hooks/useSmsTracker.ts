import { useState, useEffect, useCallback } from 'react';
import {
  checkSmsPermission,
  requestSmsPermission,
  startSmsListening,
  readSmsInbox,
  parseFinancialSms,
  isFinancialSms,
  CapturedSms,
} from '@/services/NativeSmsService';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** localStorage key used to persist captured messages across sessions. */
const STORAGE_KEY = 'sms_captured_messages_v3';

/** How many inbox messages to scan on first load. */
const INBOX_SCAN_LIMIT = 300;

/** Maximum number of messages kept in state / localStorage. */
const MAX_MESSAGES = 50;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * React hook that wraps the NativeSmsService to provide a ready‑to‑use SMS
 * tracking experience.
 *
 * - Automatically checks permission on mount.
 * - Loads previously captured messages from localStorage.
 * - On first permission grant: reads the full SMS inbox and filters financial messages.
 * - Starts listening for new incoming SMS in real-time.
 * - Parses incoming SMS and only keeps financial messages (max 50).
 *
 * @returns An object containing the tracked messages, listening status,
 *          permission state, and a `requestPermission` helper.
 */
export function useSmsTracker() {
  const [messages, setMessages] = useState<CapturedSms[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [isLoadingInbox, setIsLoadingInbox] = useState(false);

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  /** Persist messages to localStorage (fire‑and‑forget). */
  const persistMessages = useCallback((msgs: CapturedSms[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(msgs));
    } catch {
      // Storage quota exceeded or unavailable — silently ignore.
    }
  }, []);

  /** Load messages from localStorage. */
  const loadMessages = useCallback((): CapturedSms[] => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: CapturedSms[] = JSON.parse(raw);
        return parsed.slice(0, MAX_MESSAGES);
      }
    } catch {
      // Corrupted data — start fresh.
    }
    return [];
  }, []);

  // -----------------------------------------------------------------------
  // Read existing inbox (historical messages)
  // -----------------------------------------------------------------------

  const loadInboxMessages = useCallback(async () => {
    setIsLoadingInbox(true);
    try {
      const inbox = await readSmsInbox(INBOX_SCAN_LIMIT);
      if (inbox.length > 0) {
        setMessages((prev) => {
          // Merge: put inbox messages in (deduped by timestamp+sender), then
          // prepend any real-time messages that arrived first.
          const existingKeys = new Set(prev.map((m) => `${m.timestamp}_${m.sender}`));
          const fresh = inbox.filter((m) => !existingKeys.has(`${m.timestamp}_${m.sender}`));
          const merged = [...prev, ...fresh]
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, MAX_MESSAGES);
          Promise.resolve().then(() => persistMessages(merged));
          return merged;
        });
      }
    } finally {
      setIsLoadingInbox(false);
    }
  }, [persistMessages]);

  // -----------------------------------------------------------------------
  // Real-time listener
  // -----------------------------------------------------------------------

  const beginListening = useCallback(async () => {
    try {
      const removeListener = await startSmsListening((data) => {
        // Block promos, OTPs and non-bank senders
        if (!isFinancialSms(data.body, data.sender)) return;

        const { amount, type } = parseFinancialSms(data.body, 'incoming');

        const newMsg: CapturedSms = {
          sender: data.sender,
          body: data.body,
          timestamp: data.timestamp,
          parsedAmount: amount ?? undefined,
          parsedType: type,
        };

        setMessages((prev) => {
          const updated = [newMsg, ...prev].slice(0, MAX_MESSAGES);
          Promise.resolve().then(() => persistMessages(updated));
          return updated;
        });
      });

      setIsListening(true);
      return removeListener;
    } catch {
      setIsListening(false);
      return undefined;
    }
  }, [persistMessages]);

  // -----------------------------------------------------------------------
  // Mount: check permission & restore state
  // -----------------------------------------------------------------------

  useEffect(() => {
    let removeListener: (() => void) | undefined;

    (async () => {
      // Restore previously captured messages first (instant).
      const stored = loadMessages();
      if (stored.length > 0) {
        setMessages(stored);
      }

      // Check existing permission.
      const granted = await checkSmsPermission();
      setPermissionGranted(granted);

      if (granted) {
        // Load existing inbox messages from the phone.
        await loadInboxMessages();
        // Also start real-time listener for new messages.
        removeListener = await beginListening();
      }
    })();

    return () => {
      if (removeListener) {
        removeListener();
      }
      setIsListening(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  const requestPermission = useCallback(async () => {
    const granted = await requestSmsPermission();
    setPermissionGranted(granted);

    if (granted) {
      // Load existing inbox first so feed populates immediately.
      await loadInboxMessages();
      // Then start real-time listener.
      await beginListening();
    }
  }, [beginListening, loadInboxMessages]);

  return {
    /** The latest captured financial SMS messages (max 50). */
    messages,
    /** Whether the hook is currently listening for incoming SMS. */
    isListening,
    /** Whether SMS‑read permission has been granted. */
    permissionGranted,
    /** Whether the inbox is being scanned. */
    isLoadingInbox,
    /** Request permission and, if granted, load inbox + start listening. */
    requestPermission,
  } as const;
}
