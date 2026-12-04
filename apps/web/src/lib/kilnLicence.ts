import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isDesktopServer } from "@/lib/kilnLocalApp";
import { KILN_BUY_URL } from "@/lib/kilnSite";

/**
 * Kiln's licence for the desktop package. Polar sells Kiln as the merchant of record and gives every
 * buyer a licence key; Kiln activates that key once on the buyer's computer through Polar's public
 * customer-portal licence-key API (no access token is built into Kiln, and none may be: anyone can
 * read what ships) and keeps the answer in the buyer's settings folder.
 *
 * What it unlocks: the AI features (the in-editor chat, the setup that connects an AI app, and the
 * MCP bridge). Building by hand never needs a key, and neither does a development server or a
 * server someone runs themselves: only the desktop package asks (licenceRequired).
 *
 * Kiln is AGPL, so anyone may remove this check from the source; it keeps honest buyers honest.
 * Being offline never locks anyone out: only an answer from Polar that the key is no longer valid
 * (refunded, revoked or disabled in the dashboard) does.
 */

/**
 * Kiln's organisation and licence-key benefit in Polar. Fill these in once the account exists: the
 * organisation id is in Settings, the benefit id on the licence-key benefit attached to the Kiln
 * product (activation limit 3). Neither is a secret. KILN_POLAR_ORGANIZATION_ID, KILN_POLAR_BENEFIT_ID
 * and KILN_POLAR_SANDBOX=1 override them when Kiln starts, for a test purchase in Polar's sandbox.
 */
export const KILN_STORE: StoreSettings = {
  organizationId: "6b11e59a-3a8d-4c25-9221-dd37f7d871ba",
  benefitId: "d42ff6e4-7e3f-43c8-846e-1490c31d9e51",
  buyUrl: KILN_BUY_URL,
  apiUrl: "https://api.polar.sh",
};

const SANDBOX_API = "https://sandbox-api.polar.sh";

export type StoreSettings = { organizationId: string | null; benefitId: string | null; buyUrl: string; apiUrl: string };

/** The store settings with any test overrides from the environment applied. */
export function kilnStore(env: NodeJS.ProcessEnv = process.env): StoreSettings {
  return {
    ...KILN_STORE,
    organizationId: env.KILN_POLAR_ORGANIZATION_ID?.trim() || KILN_STORE.organizationId,
    benefitId: env.KILN_POLAR_BENEFIT_ID?.trim() || KILN_STORE.benefitId,
    apiUrl: env.KILN_POLAR_SANDBOX === "1" ? SANDBOX_API : KILN_STORE.apiUrl,
  };
}

const PATH = "/v1/customer-portal/license-keys";
const RECHECK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 15_000;

type Saved = {
  key: string;
  activationId: string;
  customerName?: string;
  activatedAt: number;
  checkedAt: number;
  /** "revoked" once Polar answers that the key is no longer valid. */
  state: "active" | "revoked";
  reason?: string;
};

export type LicenceStatus = {
  required: boolean;
  active: boolean;
  configured: boolean;
  buyUrl: string;
  keyEnd?: string;
  customerName?: string;
  activatedAt?: number;
  checkedAt?: number;
  revokedReason?: string;
};

type Options = {
  file?: string;
  store?: StoreSettings;
  fetch?: typeof fetch;
  now?: () => number;
  env?: NodeJS.ProcessEnv;
};

/** Only the desktop package asks for a licence. */
export function licenceRequired(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV === "production" && isDesktopServer(env);
}

/** Where the licence is kept: the user's settings folder, so it survives moving or updating Kiln. KILN_LICENCE_FILE points elsewhere (tests). */
export function licenceFile(env: NodeJS.ProcessEnv = process.env) {
  const configured = env.KILN_LICENCE_FILE?.trim();
  if (configured) return configured;
  if (process.platform === "win32") return join(env.APPDATA || join(homedir(), "AppData", "Roaming"), "Kiln", "licence.json");
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "Kiln", "licence.json");
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "Kiln", "licence.json");
}

function read(file: string): Saved | null {
  try {
    const saved = JSON.parse(readFileSync(file, "utf8")) as Saved;
    return typeof saved.key === "string" && typeof saved.activationId === "string" ? saved : null;
  } catch {
    return null;
  }
}

function write(file: string, saved: Saved) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(saved, null, 2));
}

type LicenceKey = { benefit_id?: string; status?: string; customer?: { name?: string | null } | null };
type Answer = {
  status: number;
  body: {
    /** activate: the activation's id. */
    id?: string;
    license_key?: LicenceKey;
    benefit_id?: string;
    status?: string;
    /** Polar's errors: a name in error and the reason in detail (a list of field problems for 422). */
    error?: string;
    detail?: unknown;
  } & LicenceKey;
};

/** Calls Polar's licence-key API. Throws only when Polar could not be reached; its own refusals come back as answers. */
async function call(action: "activate" | "validate" | "deactivate", fields: Record<string, string>, store: StoreSettings, options: Options): Promise<Answer> {
  const send = options.fetch ?? fetch;
  let response: Response;
  try {
    response = await send(`${store.apiUrl}${PATH}/${action}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ organization_id: store.organizationId, ...fields }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("Kiln couldn't reach the licence server. Check your internet connection and try again.");
  }
  const body = response.status === 204 ? {} : ((await response.json().catch(() => ({}))) as Answer["body"]);
  return { status: response.status, body: body ?? {} };
}

function reason(answer: Answer) {
  return typeof answer.body.detail === "string" && answer.body.detail.trim() ? answer.body.detail.trim() : null;
}

/** Polar's keys are letters, digits and dashes (some with a prefix); this only catches pasting the wrong thing. */
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

/** Activates a licence key on this computer. Throws with a message for the buyer when it can't. */
export async function activateLicence(rawKey: string, options: Options = {}): Promise<LicenceStatus> {
  const store = options.store ?? kilnStore(options.env);
  const file = options.file ?? licenceFile(options.env);
  const now = options.now ?? Date.now;
  const key = rawKey.trim();
  if (!KEY_PATTERN.test(key)) throw new Error("That doesn't look like a Kiln licence key. Copy it from your purchase email, including the dashes.");
  if (store.organizationId === null || store.benefitId === null) throw new Error("This copy of Kiln isn't set up to accept licence keys yet.");

  const platform = process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "macOS" : "Linux";
  const answer = await call("activate", { key, label: `Kiln on ${platform}` }, store, options);
  if (answer.status === 404) throw new Error("Kiln doesn't recognise that licence key. Copy it again from your purchase email.");
  if (answer.status === 403) {
    throw new Error(
      `${reason(answer) ?? "That licence key can't be activated."} Each key works on up to 3 computers: on one you no longer use, open Kiln's setup and click Move to another computer, or email support.`,
    );
  }
  if (answer.status !== 200 || !answer.body.id) {
    throw new Error(`The licence server answered ${answer.status}${reason(answer) ? `: ${reason(answer)}` : ""}. Try again in a minute.`);
  }
  const activationId = answer.body.id;
  if (answer.body.license_key?.benefit_id !== store.benefitId) {
    // A key for another of the organisation's products: give the activation back so it costs its owner nothing.
    await call("deactivate", { key, activation_id: activationId }, store, options).catch(() => undefined);
    throw new Error("That licence key is for a different product, not Kiln.");
  }
  const at = now();
  const saved: Saved = {
    key,
    activationId,
    customerName: answer.body.license_key?.customer?.name ?? undefined,
    activatedAt: at,
    checkedAt: at,
    state: "active",
  };
  write(file, saved);
  return describe(saved, options);
}

/** Gives this computer's activation back, so the key can be used on another computer. */
export async function deactivateLicence(options: Options = {}): Promise<LicenceStatus> {
  const store = options.store ?? kilnStore(options.env);
  const file = options.file ?? licenceFile(options.env);
  const saved = read(file);
  if (saved) {
    const answer = await call("deactivate", { key: saved.key, activation_id: saved.activationId }, store, options);
    // 404: Polar no longer knows the activation (or the key was revoked), so there is nothing to give back.
    if (answer.status !== 204 && answer.status !== 200 && answer.status !== 404) {
      throw new Error(`The licence couldn't be moved off this computer (the licence server answered ${answer.status}). Try again in a minute.`);
    }
    rmSync(file, { force: true });
  }
  return describe(null, options);
}

let pending: Promise<void> | null = null;

/** Asks Polar whether the key is still valid (refunds, keys revoked or disabled). Offline, or Polar having trouble, leaves everything as it was. */
export async function recheckLicence(options: Options = {}) {
  const store = options.store ?? kilnStore(options.env);
  const file = options.file ?? licenceFile(options.env);
  const now = options.now ?? Date.now;
  const saved = read(file);
  if (!saved || saved.state !== "active" || store.organizationId === null || store.benefitId === null) return;
  let answer: Answer;
  try {
    answer = await call("validate", { key: saved.key, activation_id: saved.activationId, benefit_id: store.benefitId }, store, options);
  } catch {
    return;
  }
  if (answer.status === 200 && answer.body.status === "granted" && answer.body.benefit_id === store.benefitId) {
    write(file, { ...saved, checkedAt: now() });
  } else if (answer.status === 404 || answer.status === 200) {
    // Polar answers 404 for a key that is revoked, disabled or expired, or whose activation is gone.
    write(file, { ...saved, checkedAt: now(), state: "revoked", reason: reason(answer) ?? "The licence key is no longer valid." });
  }
  // Anything else (rate limits, Polar's own errors) is not an answer about the key: try again next time.
}

function describe(saved: Saved | null, options: Options): LicenceStatus {
  const store = options.store ?? kilnStore(options.env);
  const required = licenceRequired(options.env);
  const base = { required, configured: store.organizationId !== null && store.benefitId !== null, buyUrl: store.buyUrl };
  if (!saved) return { ...base, active: !required };
  return {
    ...base,
    active: !required || saved.state === "active",
    keyEnd: saved.key.slice(-4),
    customerName: saved.customerName,
    activatedAt: saved.activatedAt,
    checkedAt: saved.checkedAt,
    ...(saved.state === "revoked" ? { revokedReason: saved.reason } : {}),
  };
}

/** The licence as the setup shows it. Starts a recheck in the background once a week. */
export function licenceStatus(options: Options = {}): LicenceStatus {
  const file = options.file ?? licenceFile(options.env);
  const now = options.now ?? Date.now;
  const saved = read(file);
  if (saved && saved.state === "active" && licenceRequired(options.env) && now() - saved.checkedAt > RECHECK_AFTER_MS && !pending) {
    pending = recheckLicence(options).finally(() => {
      pending = null;
    });
  }
  return describe(saved, options);
}

/** Whether the AI features may run: always outside the desktop package, there only with an active licence. */
export function aiUnlocked(options: Options = {}) {
  return licenceStatus(options).active;
}

export const LICENCE_NEEDED =
  "Kiln's AI features need an activated licence. Open Kiln, click the plug button on the Kiln AI chat (or Connect your AI in the setup) and enter the licence key from your purchase email.";
