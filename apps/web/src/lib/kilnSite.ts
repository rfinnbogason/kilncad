/**
 * Kiln's own web addresses, in one place. Everything in the app that links out (buy, support, download, source code,
 * release notes, the new-version check) reads them from here.
 *
 * Each can also be set at build time without editing this file:
 *   NEXT_PUBLIC_KILN_SITE_URL      Kiln's website, default https://kilncad.com
 *   NEXT_PUBLIC_SOURCE_CODE_URL    the public GitHub repository, default https://github.com/rfinnbogason/kilncad
 *   NEXT_PUBLIC_KILN_SUPPORT_URL   where buyers ask for help (a page or a mailto: address)
 *
 * The source repository must be on github.com for the new-version check to work: it reads the
 * repository's latest release. The AGPL also requires that buyers can get the source code there.
 */

const DEFAULT_SITE = "https://kilncad.com";
const DEFAULT_SOURCE = "https://github.com/rfinnbogason/kilncad";

function setting(value: string | undefined, fallback: string) {
  return (value?.trim() || fallback).replace(/\/+$/, "");
}

/** Kiln's website. */
export const KILN_SITE_URL = setting(process.env.NEXT_PUBLIC_KILN_SITE_URL, DEFAULT_SITE);

/** The public source code of Kiln (AGPL). */
export const KILN_SOURCE_URL = setting(process.env.NEXT_PUBLIC_SOURCE_CODE_URL, DEFAULT_SOURCE);

/** Where buyers get help and report bugs. */
export const KILN_SUPPORT_URL = setting(process.env.NEXT_PUBLIC_KILN_SUPPORT_URL, `${KILN_SITE_URL}/support`);

/** Where Kiln is bought. */
export const KILN_BUY_URL = `${KILN_SITE_URL}/buy`;

/** Where the newest desktop package is downloaded. */
export const KILN_DOWNLOAD_URL = `${KILN_SITE_URL}/download`;
