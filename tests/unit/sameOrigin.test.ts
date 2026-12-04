import { describe, expect, it, vi } from "vitest";
import { allowedOrigins, originMatchesRequest } from "@/lib/sameOrigin";

function request(headers: Record<string, string>, url = "http://localhost:3000/api/shared-projects") {
  return new Request(url, { method: "POST", headers });
}

describe("same-origin check behind a reverse proxy", () => {
  it("lets a request without Origin pass", () => {
    expect(originMatchesRequest(request({}), {})).toBe(true);
  });

  it("matches the Origin against the plain host", () => {
    expect(originMatchesRequest(request({ origin: "http://localhost:3000", host: "localhost:3000" }), {})).toBe(true);
    expect(originMatchesRequest(request({ origin: "http://other.test", host: "localhost:3000" }), {})).toBe(false);
  });

  it("uses the forwarded host and protocol when the proxy sends them", () => {
    const headers = { origin: "https://kiln.example.com", host: "kiln:3000", "x-forwarded-host": "kiln.example.com", "x-forwarded-proto": "https" };
    expect(originMatchesRequest(request(headers), {})).toBe(true);
  });

  it("accepts an https Origin on the same host when the proxy does not say it closed TLS", () => {
    expect(originMatchesRequest(request({ origin: "https://kiln.example.com", host: "kiln.example.com" }), {})).toBe(true);
  });

  it("stays strict when the proxy names the protocol", () => {
    const headers = { origin: "https://kiln.example.com", host: "kiln.example.com", "x-forwarded-proto": "http" };
    expect(originMatchesRequest(request(headers), {})).toBe(false);
  });

  it("does not accept another host just because it is https", () => {
    expect(originMatchesRequest(request({ origin: "https://evil.test", host: "kiln.example.com" }), {})).toBe(false);
  });

  it("accepts an origin listed in KILN_ALLOWED_ORIGINS, as full origin or bare host", () => {
    const headers = { origin: "https://kiln.example.com", host: "kiln:3000" };
    expect(originMatchesRequest(request(headers), {})).toBe(false);
    expect(originMatchesRequest(request(headers), { KILN_ALLOWED_ORIGINS: "https://kiln.example.com" })).toBe(true);
    expect(originMatchesRequest(request(headers), { KILN_ALLOWED_ORIGINS: "other.test, Kiln.Example.com/" })).toBe(true);
  });

  it("says why it refused", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    originMatchesRequest(request({ origin: "https://kiln.example.com", host: "kiln:3000" }), {});
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("KILN_ALLOWED_ORIGINS"));
    warn.mockRestore();
  });

  it("reads the list from the environment, trimmed and in lower case", () => {
    expect(allowedOrigins({ KILN_ALLOWED_ORIGINS: " HTTPS://A.test/ , b.test " })).toEqual(["https://a.test", "b.test"]);
    expect(allowedOrigins({})).toEqual([]);
  });
});

describe("originMatchesRequest in Kiln on this computer", () => {
  const desktop = { KILN_DESKTOP: "1", HOSTNAME: "127.0.0.1" };

  // DNS rebinding: a GET carries no Origin, so only the Host header gives the website away.
  it("refuses a rebound request from another site's name", () => {
    const rebound = new Request("http://127.0.0.1:3000/api/project-thumbnail?id=1", { headers: { host: "evil.test:3000" } });
    expect(originMatchesRequest(rebound, desktop)).toBe(false);
  });

  it("still accepts Kiln's own page", () => {
    const own = new Request("http://127.0.0.1:3000/api/project-thumbnail?id=1", { headers: { host: "127.0.0.1:3000" } });
    expect(originMatchesRequest(own, desktop)).toBe(true);
  });

  it("leaves servers on the network to the proxy rules", () => {
    const nas = new Request("http://0.0.0.0:3000/api/project-thumbnail?id=1", { headers: { host: "nas.lan:3000" } });
    expect(originMatchesRequest(nas, {})).toBe(true);
  });
});
