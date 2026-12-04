import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activateLicence, aiUnlocked, deactivateLicence, kilnStore, licenceRequired, licenceStatus, recheckLicence, type StoreSettings } from "@/lib/kilnLicence";

// Made-up organisation, benefit and key: no real Polar account is involved.
const ORG = "11111111-1111-4111-8111-111111111111";
const BENEFIT = "22222222-2222-4222-8222-222222222222";
const store: StoreSettings = { organizationId: ORG, benefitId: BENEFIT, buyUrl: "https://kiln.example/buy", apiUrl: "https://api.polar.test" };
const KEY = "KILN-38B1460A-5104-4067-A91D-77B872934D51";
const desktop = { NODE_ENV: "production", KILN_DESKTOP: "1", HOSTNAME: "127.0.0.1" } as unknown as NodeJS.ProcessEnv;
const DAY = 24 * 60 * 60 * 1000;

const licenceKey = { benefit_id: BENEFIT, status: "granted", customer: { name: "Test Buyer" } };
const activation = (id = "act-1", key = licenceKey) => ({ id, license_key_id: "lk-1", label: "Kiln on Windows", meta: {}, license_key: key });
const reply = (body: unknown, status = 200) =>
  status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sent = (api: ReturnType<typeof fakeApi>, call = 0) => JSON.parse(String(api.mock.calls[call][1]?.body));

let folder: string;
let file: string;
let now: number;

function fakeApi(answers: Record<string, () => Response | Promise<Response>>) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const action = String(url).split("/").pop() ?? "";
    const answer = answers[action];
    if (!answer) throw new Error(`unexpected call to ${action} with ${String(init?.body)}`);
    return answer();
  });
}

const options = (fetch: ReturnType<typeof fakeApi>, extra: Record<string, unknown> = {}) => ({
  file,
  store,
  env: desktop,
  fetch: fetch as unknown as typeof globalThis.fetch,
  now: () => now,
  ...extra,
});

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "kiln-licence-"));
  file = join(folder, "Kiln", "licence.json");
  now = Date.UTC(2026, 10, 30);
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("who needs a licence", () => {
  it("is only the desktop package", () => {
    expect(licenceRequired(desktop)).toBe(true);
    expect(licenceRequired({ NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(licenceRequired({ NODE_ENV: "production", HOSTNAME: "0.0.0.0" } as unknown as NodeJS.ProcessEnv)).toBe(false);
  });

  it("leaves a development server unlocked without a key", () => {
    const api = fakeApi({});
    expect(aiUnlocked(options(api, { env: { NODE_ENV: "development" } }))).toBe(true);
    expect(aiUnlocked(options(api))).toBe(false);
    expect(api).not.toHaveBeenCalled();
  });
});

describe("activating a key", () => {
  it("activates, keeps the activation and unlocks the AI features", async () => {
    const api = fakeApi({ activate: () => reply(activation()) });
    const status = await activateLicence(`  ${KEY}\n`, options(api));
    expect(status).toMatchObject({ required: true, active: true, keyEnd: "4D51", customerName: "Test Buyer" });
    expect(String(api.mock.calls[0][0])).toBe("https://api.polar.test/v1/customer-portal/license-keys/activate");
    const init = api.mock.calls[0][1];
    expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    expect(sent(api)).toEqual({ organization_id: ORG, key: KEY, label: expect.stringMatching(/^Kiln on /) });
    expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ key: KEY, activationId: "act-1", state: "active" });
    expect(aiUnlocked(options(api))).toBe(true);
  });

  it("explains the activation limit when Polar refuses", async () => {
    const api = fakeApi({ activate: () => reply({ error: "NotPermitted", detail: "License key activation limit reached." }, 403) });
    await expect(activateLicence(KEY, options(api))).rejects.toThrow(/activation limit reached\. Each key works on up to 3 computers/);
    expect(existsSync(file)).toBe(false);
  });

  it("says when Polar doesn't know the key", async () => {
    const api = fakeApi({ activate: () => reply({ error: "ResourceNotFound", detail: "License key not found." }, 404) });
    await expect(activateLicence(KEY, options(api))).rejects.toThrow("doesn't recognise");
  });

  it("refuses a key for another product and gives its activation back", async () => {
    const api = fakeApi({
      activate: () => reply(activation("act-9", { ...licenceKey, benefit_id: "33333333-3333-4333-8333-333333333333" })),
      deactivate: () => reply(null, 204),
    });
    await expect(activateLicence(KEY, options(api))).rejects.toThrow("different product");
    expect(api).toHaveBeenCalledTimes(2);
    expect(sent(api, 1)).toEqual({ organization_id: ORG, key: KEY, activation_id: "act-9" });
    expect(existsSync(file)).toBe(false);
  });

  it("checks the key's shape and the store before calling anyone", async () => {
    const api = fakeApi({});
    await expect(activateLicence("not a key!", options(api))).rejects.toThrow("doesn't look like");
    await expect(activateLicence(KEY, options(api, { store: { ...store, organizationId: null } }))).rejects.toThrow("isn't set up");
    expect(api).not.toHaveBeenCalled();
  });

  it("says so when the licence server can't be reached", async () => {
    const api = fakeApi({ activate: () => Promise.reject(new TypeError("fetch failed")) });
    await expect(activateLicence(KEY, options(api))).rejects.toThrow("couldn't reach");
  });
});

describe("after activation", () => {
  async function activated() {
    await activateLicence(KEY, options(fakeApi({ activate: () => reply(activation()) })));
  }

  it("stays active when offline", async () => {
    await activated();
    now += 400 * DAY;
    await recheckLicence(options(fakeApi({ validate: () => Promise.reject(new TypeError("offline")) })));
    expect(licenceStatus(options(fakeApi({ validate: () => Promise.reject(new TypeError("offline")) })))).toMatchObject({ active: true });
  });

  it("locks again when the key was refunded or disabled", async () => {
    await activated();
    const api = fakeApi({ validate: () => reply({ error: "ResourceNotFound", detail: "License key is revoked." }, 404) });
    await recheckLicence(options(api));
    expect(sent(api)).toEqual({ organization_id: ORG, key: KEY, activation_id: "act-1", benefit_id: BENEFIT });
    expect(licenceStatus(options(fakeApi({})))).toMatchObject({ active: false, revokedReason: "License key is revoked." });
  });

  it("stays active when Polar itself has trouble", async () => {
    await activated();
    await recheckLicence(options(fakeApi({ validate: () => reply({ detail: "Internal error" }, 500) })));
    await recheckLicence(options(fakeApi({ validate: () => reply({ detail: "Too many requests" }, 429) })));
    expect(licenceStatus(options(fakeApi({})))).toMatchObject({ active: true });
  });

  it("rechecks in the background once a week, not on every request", async () => {
    await activated();
    const api = fakeApi({ validate: () => reply({ ...licenceKey, id: "lk-1", key: KEY, activation: { id: "act-1" } }) });
    licenceStatus(options(api));
    expect(api).not.toHaveBeenCalled();
    now += 8 * DAY;
    licenceStatus(options(api));
    licenceStatus(options(api));
    await vi.waitFor(() => expect(JSON.parse(readFileSync(file, "utf8")).checkedAt).toBe(now));
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("moves off this computer by giving the activation back", async () => {
    await activated();
    const api = fakeApi({ deactivate: () => reply(null, 204) });
    expect(await deactivateLicence(options(api))).toMatchObject({ active: false });
    expect(sent(api)).toEqual({ organization_id: ORG, key: KEY, activation_id: "act-1" });
    expect(existsSync(file)).toBe(false);
  });

  it("keeps the licence when the activation couldn't be given back", async () => {
    await activated();
    await expect(deactivateLicence(options(fakeApi({ deactivate: () => Promise.reject(new TypeError("offline")) })))).rejects.toThrow("couldn't reach");
    expect(existsSync(file)).toBe(true);
  });
});

describe("store settings", () => {
  it("can point at Polar's sandbox for a test purchase", () => {
    const test = kilnStore({ KILN_POLAR_SANDBOX: "1", KILN_POLAR_ORGANIZATION_ID: ORG, KILN_POLAR_BENEFIT_ID: BENEFIT } as unknown as NodeJS.ProcessEnv);
    expect(test).toMatchObject({ apiUrl: "https://sandbox-api.polar.sh", organizationId: ORG, benefitId: BENEFIT });
    expect(kilnStore({} as NodeJS.ProcessEnv).apiUrl).toBe("https://api.polar.sh");
  });
});
