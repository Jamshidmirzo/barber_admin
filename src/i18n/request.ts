import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import {
  defaultLocale,
  isLocale,
  localeCookieName,
  localeFromAcceptLanguage,
} from "./config";
import { NAMESPACES } from "./namespaces";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(localeCookieName)?.value;
  // Saved choice first; otherwise follow the browser/system language.
  const locale = isLocale(cookieLocale)
    ? cookieLocale
    : (localeFromAcceptLanguage((await headers()).get("accept-language")) ??
      defaultLocale);

  const messages: Record<string, unknown> = {};
  await Promise.all(
    NAMESPACES.map(async (ns) => {
      const mod = await import(`./messages/${locale}/${ns}.json`);
      messages[ns] = mod.default ?? mod;
    })
  );

  return { locale, messages };
});
