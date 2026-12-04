import { describe, expect, it } from "vitest";
import { SOURCE_CODE_URL } from "@/lib/appUpdate";
import { KILN_STORE } from "@/lib/kilnLicence";
import { KILN_BUY_URL, KILN_DOWNLOAD_URL, KILN_SITE_URL, KILN_SOURCE_URL, KILN_SUPPORT_URL } from "@/lib/kilnSite";
import { LANGUAGES, LANGUAGE_INFO } from "@/lib/languages";

describe("Kiln's web addresses", () => {
  it("all hang off the one site setting", () => {
    expect(KILN_SITE_URL).not.toMatch(/\/$/);
    expect(KILN_BUY_URL).toBe(`${KILN_SITE_URL}/buy`);
    expect(KILN_DOWNLOAD_URL).toBe(`${KILN_SITE_URL}/download`);
  });

  it("are what the update check, the licence box and the footer use", () => {
    expect(SOURCE_CODE_URL).toBe(KILN_SOURCE_URL);
    expect(KILN_STORE.buyUrl).toBe(KILN_BUY_URL);
    for (const language of LANGUAGES) expect(LANGUAGE_INFO[language].communityUrl, language).toBe(KILN_SUPPORT_URL);
  });
});
