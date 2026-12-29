/** Change this whenever the text in legal-text.ts changes, so each booking shows what was agreed to. */
export const POLICY_VERSION = "2026-12-28-draft";

export const consentNow = () => ({ consentAt: new Date(), consentVersion: POLICY_VERSION });
