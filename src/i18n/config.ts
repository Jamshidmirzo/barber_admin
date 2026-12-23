export const locales = ["ru", "en", "ko", "uz"] as const;
export type Locale = (typeof locales)[number];
/// Used only when neither a saved choice (cookie) nor any of the browser's
/// preferred languages (Accept-Language) is one we support.
export const defaultLocale: Locale = "en";
export const localeCookieName = "barber_admin_locale";

export const localeLabels: Record<Locale, string> = {
  ru: "Русский",
  en: "English",
  ko: "한국어",
  uz: "O'zbekcha",
};

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

/// Picks the first supported locale from an Accept-Language header
/// ("ko-KR,ko;q=0.9,en-US;q=0.8" → "ko"), honouring q-weights.
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      const weight = q ? Number(q.trim().slice(2)) : 1;
      return { lang: tag.trim().toLowerCase().split("-")[0], weight: isNaN(weight) ? 0 : weight, i };
    })
    .filter((e) => e.lang && e.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const { lang } of ranked) {
    if (isLocale(lang)) return lang;
  }
  return null;
}
