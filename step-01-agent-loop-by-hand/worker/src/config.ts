// Pinned model and runtime configuration for Step 01 (Zero-Cost Route: Google AI Studio Gemini API).
// Keeping the model pinned in one place makes every run reproducible and easy to audit.

export const MODEL_CONFIG = {
  provider: "google-gemini" as const,
  model: "gemini-3.5-flash-lite" as const,
  maxOutputTokens: 4096,
  temperature: 0,
} as const;

export const ALLOWED_COMPANIES = ["karachi-foods", "lahore-traders"] as const;
export type CompanySlug = (typeof ALLOWED_COMPANIES)[number];
