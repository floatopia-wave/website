/**
 * Where customers send the deposit. Copied from the current live booking page (Lovable /book),
 * which the roadmap marks as the owner's real GCash/PNB details. OWNER TO CONFIRM before launch.
 * Replaced by the backend's list once Apps Script offers `getConfig`.
 */
export type PaymentAccount = { method: string; label: string; accountName: string; accountNumber: string };

export const paymentAccounts: PaymentAccount[] = [
  { method: "GCash", label: "GCash", accountName: "Joselito Cabunilas", accountNumber: "09533773225" },
  { method: "PNB", label: "PNB bank transfer", accountName: "Teresita Cabunilas", accountNumber: "401810021247" },
];

/** Payment methods the existing Apps Script accepts. */
export const paymentMethods = ["GCash", "PNB", "Bank Transfer", "Other Transfer"] as const;

/** Upload limits. Kept under the host's 4.5 MB request limit after base64 encoding. */
export const proofUpload = {
  types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const,
  /** Largest file accepted from the customer's device before compression. */
  maxInputBytes: 15 * 1024 * 1024,
  /** Largest file actually sent (images are compressed in the browser first). */
  maxSendBytes: 3 * 1024 * 1024,
};
