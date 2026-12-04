import type { Language } from "@/lib/i18n";


export type SupportSettings = {
  /** NEXT_PUBLIC_SPONSOR_URL: the operator's own address. */
  url?: string;
  /** NEXT_PUBLIC_SPONSOR_LABEL: the operator's own wording for the link. */
  label?: string;
  /** NEXT_PUBLIC_SUPPORT_HINT: "off" keeps the reminder card and the built-in link away. */
  hint?: string;
};

export type SupportLink = { href: string; label: string };

function switchedOff(settings: SupportSettings) {
  return settings.hint?.trim().toLowerCase() === "off";
}

/**
 * The support link of the footer: only an address the operator set, used as given.
 * Kiln is a paid product, so it has no donation page of its own to point at.
 * The language is kept in the signature for callers; an own address is used as it is.
 */
export function supportLink(settings: SupportSettings, _language: Language): SupportLink | null {
  const own = settings.url?.trim();
  return own ? { href: own, label: settings.label?.trim() ?? "" } : null;
}

/** Whether the reminder card may appear: only with the operator's own address, and not switched off. */
export function supportCardEnabled(settings: SupportSettings): boolean {
  return Boolean(settings.url?.trim()) && !switchedOff(settings);
}
