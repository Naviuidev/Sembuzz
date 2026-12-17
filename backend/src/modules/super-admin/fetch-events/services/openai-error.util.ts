const BILLING_MARKERS = [
  'no credits remaining',
  'insufficient_quota',
  'exceeded your current quota',
  'billing hard limit',
];

export function isOpenAiBillingExhausted(err: unknown): boolean {
  const msg = openAiErrorMessage(err).toLowerCase();
  if (!msg) return false;
  return BILLING_MARKERS.some((m) => msg.includes(m));
}

export function openAiErrorMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const e = err as {
      message?: string;
      code?: string;
      error?: { message?: string; code?: string };
    };
    return e.message || e.error?.message || e.code || e.error?.code || '';
  }
  return String(err);
}

/** Normalize OpenAI failures for sync run logs and admin UIs. */
export function toOpenAiUserError(err: unknown): Error {
  if (isOpenAiBillingExhausted(err)) {
    return new Error(
      'OpenAI: no credits remaining on this API key. Add credits at https://platform.openai.com/settings/organization/billing/ — university event sync requires GPT extraction.',
    );
  }
  const msg = openAiErrorMessage(err);
  if (msg) return new Error(msg);
  return err instanceof Error ? err : new Error(String(err));
}