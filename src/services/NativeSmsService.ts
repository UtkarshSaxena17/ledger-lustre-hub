import { registerPlugin, Capacitor } from '@capacitor/core';

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

/**
 * Represents a single captured SMS message, optionally enriched with
 * parsed financial data.
 */
export interface CapturedSms {
  sender: string;
  body: string;
  timestamp: number;
  direction?: 'incoming' | 'outgoing' | 'other';
  parsedAmount?: number;
  parsedType?: 'debit' | 'credit' | 'unknown';
}

/**
 * Native bridge contract for the custom NativeSms Capacitor plugin.
 * The plugin is expected to be implemented on the Android side and
 * registered under the name "NativeSms".
 */
export interface NativeSmsPlugin {
  /** Check whether the SMS‑read permission has already been granted. */
  checkPermissions(): Promise<{ sms: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' }>;

  /** Prompt the user for SMS‑read permission. */
  requestPermissions(): Promise<{ sms: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' }>;

  /**
   * Read existing messages from ALL SMS folders (inbox + sent).
   * @param options.limit  Max number of messages to return (default 300, max 500).
   */
  readInbox(options?: { limit?: number }): Promise<{ messages: { sender: string; body: string; timestamp: number; direction: string }[] }>;

  /**
   * Register a listener that fires every time a new SMS arrives on the
   * device.  Returns a handle whose `remove()` method unregisters the
   * listener.
   */
  addListener(
    eventName: 'onSMSArrive',
    callback: (data: { sender: string; body: string; timestamp: number }) => void,
  ): Promise<{ remove: () => void }>;
}

// ---------------------------------------------------------------------------
// Plugin registration
// ---------------------------------------------------------------------------

/**
 * The registered NativeSms plugin instance.
 * Can be imported directly when lower‑level access is needed.
 */
export const NativeSms = registerPlugin<NativeSmsPlugin>('NativeSms');

// ---------------------------------------------------------------------------
// Permission helpers
// ---------------------------------------------------------------------------

/**
 * Check whether SMS permission is currently granted.
 *
 * @returns `true` if the permission is granted, `false` otherwise (including
 *          on platforms where the plugin is unavailable, e.g. the web).
 */
export async function checkSmsPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return localStorage.getItem('web_sms_permission_granted') === 'true';
  }
  try {
    const status = await NativeSms.checkPermissions();
    return status.sms === 'granted';
  } catch {
    // Plugin unavailable (web) or unexpected error — treat as denied.
    return false;
  }
}

/**
 * Request SMS permission from the user.
 *
 * @returns `true` if the permission was granted after the request, `false`
 *          otherwise.
 */
export async function requestSmsPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    localStorage.setItem('web_sms_permission_granted', 'true');
    return true;
  }
  try {
    const status = await NativeSms.requestPermissions();
    return status.sms === 'granted';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Inbox reader
// ---------------------------------------------------------------------------

/**
 * Read existing financial SMS messages from the device inbox.
 * Only works on native Android (no-op on web, returns empty array).
 *
 * @param limit - How many of the most-recent messages to scan (default 200).
 * @returns Array of CapturedSms objects for messages that look financial.
 */
export async function readSmsInbox(limit = 300): Promise<CapturedSms[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    const { messages } = await NativeSms.readInbox({ limit });
    const financial: CapturedSms[] = [];
    for (const m of messages) {
      // Pass sender so isFinancialSms can apply stricter rules for non-bank senders
      if (!isFinancialSms(m.body, m.sender)) continue;
      const dir = (m.direction as string) ?? 'incoming';
      const { amount, type } = parseFinancialSms(m.body, dir);
      financial.push({
        sender: m.sender,
        body: m.body,
        timestamp: m.timestamp,
        direction: (dir as CapturedSms['direction']) ?? 'other',
        parsedAmount: amount ?? undefined,
        parsedType: type,
      });
    }
    return financial;
  } catch (e) {
    console.warn('[NativeSmsService] readSmsInbox failed', e);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Listener management
// ---------------------------------------------------------------------------

/**
 * Start listening for incoming SMS messages.
 *
 * @param callback - Invoked with the raw SMS data every time a message
 *                   arrives on the device.
 * @returns A cleanup function that removes the listener when called.
 */
export async function startSmsListening(
  callback: (data: { sender: string; body: string; timestamp: number }) => void,
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    // On the web, simulate receiving a mock financial SMS after 3 seconds of activation
    const timer = setTimeout(() => {
      callback({
        sender: 'AD-HDFCBK',
        body: 'Alert: Your HDFC Bank account XX1234 has been debited for Rs.1,500.00 via UPI spent at Merchant Store on 30-May-2026. Avail Bal: Rs.34,250.00.',
        timestamp: Date.now(),
      });
    }, 3000);
    return () => clearTimeout(timer);
  }
  const handle = await NativeSms.addListener('onSMSArrive', callback);
  return handle.remove;
}

/**
 * Stop listening for SMS messages by invoking the cleanup handle returned
 * by {@link startSmsListening}.
 *
 * @param handle - The remove function previously returned by
 *                 `startSmsListening`.
 */
export function stopSmsListening(handle: () => void): void {
  handle();
}

// ---------------------------------------------------------------------------
// Bank sender detection
// ---------------------------------------------------------------------------

/**
 * In India, commercial SMS senders use the format XX-XXXXXX.
 * Bank sender IDs contain bank-related keywords in their 6-char code.
 * This checks whether a sender ID belongs to a bank or financial institution.
 */
export function isBankSender(sender: string): boolean {
  if (!sender) return false;
  // Strip the XX- telecom prefix if present  (e.g. "AD-HDFCB" → "HDFCB")
  const code = sender.replace(/^[A-Z0-9]{2}-/i, '').toUpperCase();
  const full = sender.toUpperCase();

  // Explicit known bank sender code fragments
  const BANK_CODES = [
    // HDFC Bank
    'HDFCB', 'HDFCBK',
    // ICICI Bank
    'ICICI', 'ICICIB',
    // State Bank of India
    'SBIINB', 'SBISMS', 'SBICRD', 'SBIUPI', 'SBIBNK',
    // Axis Bank
    'AXISBK', 'AXISB',
    // Kotak Mahindra Bank
    'KOTAKB', 'KOTAK',
    // Punjab National Bank
    'PNBSMS', 'PNBBNK',
    // Bank of Baroda
    'BOBBNK', 'BOBCRD',
    // Bank of India
    'BOIIND', 'BOISBI',
    // Union Bank
    'UNIONB', 'UNBNK',
    // Canara Bank
    'CANBNK', 'CANBK',
    // Central Bank
    'CENTBK', 'CNTBNK',
    // Indian Bank
    'INDBNK', 'INDBK',
    // IDBI Bank
    'IDBIBK', 'IDBIBN',
    // Yes Bank
    'YESBNK', 'YESBK',
    // IndusInd Bank
    'INDUSB', 'INDUSL',
    // RBL Bank
    'RBLBNK', 'RBLBK',
    // Standard Chartered
    'SCBANK', 'SCBNK',
    // Paytm Payments Bank
    'PAYTMB', 'PYTMNK',
    // Airtel Payments Bank
    'AIRBNK', 'AIRTLB',
    // Federal Bank
    'FEDBNK', 'FEDBK',
    // South Indian Bank
    'SIBBNK', 'SIBANK',
    // Karnataka Bank
    'KARBNK', 'KARBK',
    // Karur Vysya Bank
    'KVBNK', 'KVBBNK',
    // UCO Bank
    'UCOBNK', 'UCOBK',
    // Bandhan Bank
    'BANDNB', 'BANDHN',
    // IDFC First Bank
    'IDFCBK', 'IDFCFB',
    // AU Small Finance Bank
    'AUBANK', 'AUBNK',
    // Jana Small Finance Bank
    'JANBNK',
    // Ujjivan Small Finance Bank
    'UJJBNK', 'UJJIVN',
    // Equitas Small Finance Bank
    'EQUBNK',
    // Jupiter / Fi / Niyox (neo-banks)
    'JUPBNK', 'FIBKNG', 'NIYOBK',
    // Generic bank keyword fragments
    'BANK', 'BNK', 'FINC', 'CRED',
  ];

  return BANK_CODES.some((c) => code.includes(c) || full.includes(c));
}

// ---------------------------------------------------------------------------
// Promotional / OTP SMS detection
// ---------------------------------------------------------------------------

/**
 * Returns true if the SMS body looks like a promotional ad or OTP message
 * that should NEVER appear in the financial feed.
 */
export function isPromotionalOrOtp(body: string): boolean {
  const lower = body.toLowerCase();

  // Promotional ad signals
  const PROMO_SIGNALS = [
    'use code', 'promo code', 'coupon code', 'offer code', 'discount code',
    '% off on rs', '% off on ₹', 'offers rs', 'offers ₹',
    'click here', 'tap here', 'shop now', 'order now', 'book now',
    'hurry', 'limited time', 'expires today', 'valid till',
    'download app', 'install app', 'free delivery', 'free shipping',
    'lucky draw', 'you have won', 'congratulations you',
    'unsubscribe', 'to stop sms',
  ];

  // OTP / verification signals
  const OTP_SIGNALS = [
    'otp is', 'otp:', 'otp -', 'otp for', 'your otp',
    'one time password', 'one time pin',
    'verification code', 'verify your',
    'do not share', 'never share',
    'login otp', 'sign in code',
  ];

  return (
    PROMO_SIGNALS.some((k) => lower.includes(k)) ||
    OTP_SIGNALS.some((k) => lower.includes(k))
  );
}

// ---------------------------------------------------------------------------
// Financial SMS parsing
// ---------------------------------------------------------------------------

/** Keywords that indicate a *debit* (outgoing money) transaction. */
const DEBIT_KEYWORDS = [
  // Standard bank alert words
  'debited', 'debit', 'spent', 'withdrawn', 'withdrawal', 'deducted',
  'paid', 'purchase', 'charged',
  // UPI / transfer confirmations
  'sent', 'transferred', 'transfer', 'payment of', 'payment done',
  'successfully paid', 'bill paid', 'emi paid', 'amount deducted',
  // Short codes used in SMS
  'dr.', ' dr ', 'dr-', '(dr)', 'amt dr',
  // More bank phrases
  'txn of', 'transaction of', 'used at', 'used for',
];

/** Keywords that indicate a *credit* (incoming money) transaction. */
const CREDIT_KEYWORDS = [
  // Standard bank alert words
  'credited', 'credit', 'received', 'deposited', 'refund', 'cashback',
  // Incoming transfer confirmations
  'money received', 'amount received', 'imps credit', 'neft credit',
  'upi credit', 'salary', 'interest credited',
  // Short codes
  'cr.', ' cr ', 'cr-', '(cr)', 'amt cr',
];

/**
 * Regex that captures monetary amounts in common Indian formats:
 *  - ₹1,234.56  (modern format)
 *  - Rs.1,234.56 / Rs 1,234.56
 *  - INR 1234 / INR 1,234.56
 *  - Rs.1234
 *
 * The first capture group is the raw numeric string.
 */
const AMOUNT_REGEX = /(?:₹|Rs\.?|INR)\s?([\d,]+(?:\.\d{1,2})?)/i;

/**
 * Parse the body of an SMS for financial transaction details.
 *
 * @param body - The raw text content of the SMS.
 * @param direction - 'incoming' | 'outgoing' | 'other'
 * @returns An object containing the extracted `amount` and transaction `type`.
 */
export function parseFinancialSms(
  body: string,
  direction?: string,
): { amount: number | null; type: 'debit' | 'credit' | 'unknown' } {
  const lowerBody = body.toLowerCase();

  // Pass 1: explicit keyword scan
  let type: 'debit' | 'credit' | 'unknown' = 'unknown';
  if (DEBIT_KEYWORDS.some((kw) => lowerBody.includes(kw))) {
    type = 'debit';
  } else if (CREDIT_KEYWORDS.some((kw) => lowerBody.includes(kw))) {
    type = 'credit';
  }

  // Pass 2: regex short-code patterns  e.g. "A/c XX1234 Dr INR 500"
  if (type === 'unknown') {
    if (/\bdr\b/i.test(body) || /\bdebit\b/i.test(body)) {
      type = 'debit';
    } else if (/\bcr\b/i.test(body) || /\bcredit\b/i.test(body)) {
      type = 'credit';
    }
  }

  // Pass 3: direction fallback
  if (type === 'unknown' && direction === 'outgoing') {
    type = 'debit';
  }

  // Extract monetary amount
  const match = body.match(AMOUNT_REGEX);
  const amount = match ? parseFloat(match[1].replace(/,/g, '')) : null;

  return { amount, type };
}

/**
 * Returns true if this SMS looks like a bank/financial transaction.
 *
 * Rules (applied in order):
 *  1. Immediately reject promotional ads and OTP messages.
 *  2. If sender is a known bank → accept if it has keywords OR a monetary amount.
 *  3. If sender is unknown → only accept if it has strong transaction keywords.
 *     (amount alone is not enough, to block restaurant/shop promo SMS)
 *
 * @param body   - Raw SMS body text.
 * @param sender - Sender ID (e.g. "AD-HDFCB", "AX-TACOB").
 */
export function isFinancialSms(body: string, sender?: string): boolean {
  // Step 1: block promos and OTPs regardless of sender
  if (isPromotionalOrOtp(body)) return false;

  const lower = body.toLowerCase();

  // Step 2: keyword check (works for all senders)
  const hasDebitKw  = DEBIT_KEYWORDS.some((kw) => lower.includes(kw));
  const hasCreditKw = CREDIT_KEYWORDS.some((kw) => lower.includes(kw));
  if (hasDebitKw || hasCreditKw) return true;

  // Step 3: amount-based detection — ONLY for verified bank senders
  if (sender && isBankSender(sender)) {
    return AMOUNT_REGEX.test(body);
  }

  // Unknown sender without a strong keyword → not a bank message, reject
  return false;
}
