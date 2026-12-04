import { describe, expect, it } from "vitest";
import { supportCardEnabled, supportLink } from "@/lib/supportLink";

describe("supportLink", () => {
  it("shows no donation link when the operator sets none", () => {
    expect(supportLink({}, "de")).toBeNull();
    expect(supportLink({ url: "  ", hint: "" }, "en")).toBeNull();
  });

  it("uses an address of the operator's own as given, with their wording", () => {
    expect(supportLink({ url: "/support.html", label: " Spenden " }, "de")).toEqual({ href: "/support.html", label: "Spenden" });
    expect(supportLink({ hint: "off", url: "https://example.org/donate" }, "en")?.href).toBe("https://example.org/donate");
  });

  it("shows the reminder card only for an own address that is not switched off", () => {
    expect(supportCardEnabled({})).toBe(false);
    expect(supportCardEnabled({ url: "https://example.org/donate" })).toBe(true);
    expect(supportCardEnabled({ url: "https://example.org/donate", hint: "off" })).toBe(false);
  });
});
