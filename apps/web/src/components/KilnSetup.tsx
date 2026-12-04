"use client";

import { Check, ClipboardCopy, ExternalLink, Hand, KeyRound, LoaderCircle, MessageSquare, MousePointer2, Plug, RotateCcw, Sparkles, Terminal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EXAMPLE_PROMPTS as EXAMPLES, TEST_PROMPT } from "@/lib/kilnSetupPrompts";
import { inEditorChatEnabled } from "@/lib/kilnFeatures";
import { DESKTOP_BUILD } from "@/lib/kilnLocalApp";
import { KILN_SOURCE_URL, KILN_SUPPORT_URL } from "@/lib/kilnSite";
import { LIVE_MS } from "@/lib/kilnAiStatus";

/** The in-editor chat, off in the desktop package until approved (lib/kilnFeatures.ts). */
const CHAT_ON = inEditorChatEnabled(DESKTOP_BUILD);

/**
 * Kiln's first-run setup, on the start page: what Kiln is, connecting the user's own AI app
 * to Kiln over MCP, and starting the first design. Kiln has no AI of its own and never takes an
 * API key: the AI app (Claude Desktop, Claude Code, Codex, Cursor, ...) connects to Kiln's MCP
 * server and builds in the open editor.
 *
 * It opens by itself until it has been finished or closed once; the chat's plug button opens it
 * again (the "kiln:open-setup" event, with { step: "connect" } to go straight to connecting).
 * English only for now, like the chat panel.
 */

const SETUP_ROUTE = "/api/kiln-setup";
const DONE_KEY = "kiln.setupDone";
// Read by ClaudeChatPanel when it mounts: open the chat, and put this text in its box.
export const CHAT_OPEN_KEY = "kiln.claudeChat.open";
export const CHAT_DRAFT_KEY = "kiln.claudeChat.draft";
export const OPEN_SETUP_EVENT = "kiln:open-setup";
// Heard by ClaudeChatPanel: open the chat, with { draft } put in its box.
export const OPEN_CHAT_EVENT = "kiln:open-chat";
// Heard by ClaudeChatPanel: the licence was activated or moved off this computer.
export const LICENCE_CHANGED_EVENT = "kiln:licence-changed";

type Status = {
  claudeDesktop: { installed: boolean; connected: boolean };
  claudeCode?: string | null;
  claudeCodeCommand: string;
  config: unknown;
  lastClientAt: number | null;
  licence: Licence;
};
// The desktop package's licence (lib/kilnLicence.ts): the AI features need an active one there.
type Licence = {
  required: boolean;
  active: boolean;
  configured: boolean;
  buyUrl: string;
  keyEnd?: string;
  customerName?: string;
  revokedReason?: string;
};
type Step = "welcome" | "connect" | "start";


const HAND_TIPS = [
  { title: "Drop a shape", body: "Drag a box, cylinder or any shape from the shape library onto the plate." },
  { title: "Size and move it", body: "Pull the white handles, or click a size and type the millimetres. Drag the shape to move it; the arrow above it lifts it." },
  { title: "Cut holes", body: "Make a shape a hole, place it where the hole goes, select both and press Group (Ctrl+G)." },
  { title: "Undo anything", body: "Ctrl+Z steps back, Ctrl+Y forward. Your design saves itself as you work." },
];

function remember(key: string, value: string | null, storage: "local" | "session" = "local") {
  try {
    const store = storage === "local" ? window.localStorage : window.sessionStorage;
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch {
    // Without storage the setup simply shows again next time.
  }
}

/** Opens the setup from anywhere, e.g. the chat panel. */
export function openKilnSetup(step: Step = "connect") {
  window.dispatchEvent(new CustomEvent(OPEN_SETUP_EVENT, { detail: { step } }));
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="kiln-setup-copy"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        });
      }}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <ClipboardCopy size={14} aria-hidden="true" />} {copied ? "Copied" : label}
    </button>
  );
}

/**
 * inEditor: shown over an open design. It then never opens by itself, and its last step goes back
 * to that design instead of starting a new one.
 */
export function KilnSetup({ onStartDesign, inEditor = false }: { onStartDesign: () => void; inEditor?: boolean }) {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("welcome");
  const [status, setStatus] = useState<Status | null>(null);
  const [adding, setAdding] = useState<"claude-desktop" | "claude-code" | null>(null);
  const [added, setAdded] = useState<"claude-desktop" | "claude-code" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handTips, setHandTips] = useState(false);
  const [licenceKey, setLicenceKey] = useState("");
  const [licenceBusy, setLicenceBusy] = useState(false);
  const [desktopBusy, setDesktopBusy] = useState<"open" | "restart" | null>(null);
  const [restarted, setRestarted] = useState(false);
  const openedAt = useRef(Date.now());

  const refresh = useCallback(async (quick = false) => {
    try {
      const response = await fetch(`${SETUP_ROUTE}${quick ? "?quick=1" : ""}`, { cache: "no-store" });
      if (!response.ok) return null;
      const next = (await response.json()) as Status;
      // A quick answer leaves out Claude Code's version: keep the one already known.
      setStatus((current) => ({ ...next, claudeCode: "claudeCode" in next ? next.claudeCode : current?.claudeCode }));
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);
    if (!local) return;
    void refresh().then((first) => {
      if (!first) return;
      setAvailable(true);
      let done = false;
      try {
        done = window.localStorage.getItem(DONE_KEY) === "1";
      } catch {
        done = false;
      }
      if (!done && !inEditor) setOpen(true);
    });
  }, [refresh, inEditor]);

  useEffect(() => {
    const show = (event: Event) => {
      const wanted = (event as CustomEvent<{ step?: Step }>).detail?.step;
      setStep(wanted ?? "connect");
      setError(null);
      openedAt.current = Date.now();
      setOpen(true);
      void refresh();
    };
    window.addEventListener(OPEN_SETUP_EVENT, show);
    return () => window.removeEventListener(OPEN_SETUP_EVENT, show);
  }, [refresh]);

  // While connecting, watch for the AI app's first call to Kiln.
  useEffect(() => {
    if (!open || step !== "connect") return;
    const timer = window.setInterval(() => void refresh(true), 3000);
    return () => window.clearInterval(timer);
  }, [open, step, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!available || !open) return null;

  function close() {
    remember(DONE_KEY, "1");
    setOpen(false);
  }

  async function add(app: "claude-desktop" | "claude-code") {
    setAdding(app);
    setError(null);
    try {
      const response = await fetch(SETUP_ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ add: app }) });
      const payload = (await response.json().catch(() => null)) as (Status & { error?: string }) | null;
      if (!response.ok || !payload) throw new Error(payload?.error || `Setup answered ${response.status}`);
      setStatus(payload);
      setAdded(app);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setAdding(null);
    }
  }

  async function licence(action: "activate" | "deactivate") {
    if (action === "deactivate" && !window.confirm("Move your Kiln licence off this computer? The AI features stop here until you enter the key again, and the key is free to use on another computer.")) return;
    setLicenceBusy(true);
    setError(null);
    try {
      const response = await fetch(SETUP_ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "activate" ? { licence: action, key: licenceKey } : { licence: action }),
      });
      const payload = (await response.json().catch(() => null)) as (Status & { error?: string }) | null;
      if (!response.ok || !payload) throw new Error(payload?.error || `Setup answered ${response.status}`);
      setStatus(payload);
      setLicenceKey("");
      window.dispatchEvent(new Event(LICENCE_CHANGED_EVENT));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLicenceBusy(false);
    }
  }

  // Opens Claude Desktop, or restarts it so it loads Kiln. Restarting stops a reply it's writing: only on a click.
  async function claudeDesktop(action: "open" | "restart") {
    setDesktopBusy(action);
    setError(null);
    try {
      const response = await fetch(SETUP_ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claudeDesktop: action }) });
      const payload = (await response.json().catch(() => null)) as (Status & { error?: string }) | null;
      if (!response.ok || !payload) throw new Error(payload?.error || `Setup answered ${response.status}`);
      setStatus(payload);
      if (action === "restart") setRestarted(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setDesktopBusy(null);
    }
  }

  function start(withChat: boolean) {
    remember(DONE_KEY, "1");
    setOpen(false);
    if (inEditor) {
      if (withChat) window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: {} }));
      return;
    }
    remember(CHAT_OPEN_KEY, withChat ? "1" : null, "session");
    remember(CHAT_DRAFT_KEY, null, "session");
    onStartDesign();
  }

  const reached = status?.lastClientAt ?? null;
  const reachedNow = reached !== null && reached >= openedAt.current - 60_000;
  // An AI app has Kiln loaded right now (its MCP server checks in every minute).
  const live = reached !== null && Date.now() - reached < LIVE_MS;
  const inDesktop = Boolean(status?.claudeDesktop.connected);
  const connected = reached !== null || Boolean(status?.claudeDesktop.connected) || added !== null;
  const steps: Step[] = ["welcome", "connect", "start"];
  const config = status ? JSON.stringify(status.config, null, 2) : "";
  const locked = Boolean(status?.licence.required && !status.licence.active);

  return (
    <div className="kiln-setup-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="kiln-setup" role="dialog" aria-modal="true" aria-labelledby="kiln-setup-title">
        <button type="button" className="kiln-setup-close" onClick={close} aria-label="Close setup" title="Close">
          <X size={18} />
        </button>
        <ol className="kiln-setup-steps" aria-label="Setup steps">
          {steps.map((name, index) => (
            <li key={name} className={name === step ? "current" : steps.indexOf(step) > index ? "done" : ""}>
              {index + 1}. {name === "welcome" ? "Welcome" : name === "connect" ? "Connect your AI" : "Start building"}
            </li>
          ))}
        </ol>

        {step === "welcome" ? (
          <div className="kiln-setup-body">
            <img className="kiln-setup-logo" src="/assets/kiln/kiln-icon.svg" alt="" width={56} height={56} />
            <h2 id="kiln-setup-title">Welcome to Kiln</h2>
            <p className="kiln-setup-lead">Design parts for your 3D printer by describing them to your AI, or by building them yourself. Both work on the same design, so you can switch at any moment.</p>
            <div className="kiln-setup-ways">
              <div className="kiln-setup-way">
                <Sparkles size={20} aria-hidden="true" />
                <strong>Ask your AI</strong>
                <span>Connect the AI app you already use, like Claude, and tell it what you need. It builds the part in Kiln while you watch, checks the sizes and shows you the result.</span>
              </div>
              <div className="kiln-setup-way">
                <Hand size={20} aria-hidden="true" />
                <strong>Build by hand</strong>
                <span>Drag shapes onto the plate, size them to the millimetre, cut holes, round edges and add threads. Fix anything the AI made the same way.</span>
              </div>
            </div>
            <div className="kiln-setup-actions">
              <button type="button" className="kiln-setup-primary" onClick={() => setStep("connect")}>
                Get started
              </button>
            </div>
          </div>
        ) : null}

        {step === "connect" ? (
          <div className="kiln-setup-body">
            <h2 id="kiln-setup-title">Connect your AI app</h2>
            <p className="kiln-setup-lead">
              Your AI app connects to Kiln over MCP, the standard way AI apps use other programs. It then builds in your open design. Kiln needs no API key and runs no AI of its own: you use your own AI account.
            </p>

            {locked && status ? (
              <div className="kiln-setup-option kiln-setup-licence">
                <div className="kiln-setup-option-head">
                  <KeyRound size={18} aria-hidden="true" />
                  <strong>Activate your Kiln licence</strong>
                </div>
                {status.licence.revokedReason ? (
                  <p className="kiln-setup-error" role="alert">Your licence is no longer active. {status.licence.revokedReason}</p>
                ) : null}
                <p>
                  Building by hand is free. Connecting an AI app{CHAT_ON ? " and the Kiln AI chat" : ""} needs a licence: enter the key from your purchase email (it starts with KILN-, not the discount code). Kiln checks it
                  online once, then works offline too.
                </p>
                <form
                  className="kiln-setup-licence-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void licence("activate");
                  }}
                >
                  <input
                    type="text"
                    value={licenceKey}
                    onChange={(event) => setLicenceKey(event.target.value)}
                    placeholder="KILN-XXXX-XXXX-XXXX"
                    aria-label="Licence key"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button type="submit" className="kiln-setup-secondary" disabled={licenceBusy || !licenceKey.trim()}>
                    {licenceBusy ? <LoaderCircle size={14} className="spin" /> : <Check size={14} aria-hidden="true" />} Activate
                  </button>
                </form>
                <p className="kiln-setup-small">
                  No key yet?{" "}
                  <a href={status.licence.buyUrl} target="_blank" rel="noopener noreferrer">
                    Buy Kiln <ExternalLink size={12} aria-hidden="true" />
                  </a>
                  {" · "}
                  <a href={KILN_SOURCE_URL} target="_blank" rel="noopener noreferrer">
                    Source code (AGPL)
                  </a>
                </p>
              </div>
            ) : null}

            {!locked ? (
            <>
            <div className={`kiln-setup-option kiln-setup-desktop${inDesktop ? " chosen" : ""}`}>
              <div className="kiln-setup-option-head">
                <MessageSquare size={18} aria-hidden="true" />
                <strong>Claude Desktop</strong>
                <span className="kiln-setup-tag">Easiest</span>
              </div>
              <ol className="kiln-setup-numbered">
                <li className={inDesktop ? "done" : "current"}>
                  <div>
                    <strong>Add Kiln to Claude Desktop</strong>
                    {inDesktop ? (
                      <p className="kiln-setup-ok"><Check size={16} aria-hidden="true" /> Added. Your other Claude Desktop settings are unchanged.</p>
                    ) : (
                      <>
                        <p>
                          {status?.claudeDesktop.installed ? "One click puts Kiln in Claude Desktop's settings." : (
                            <>
                              First install{" "}
                              <a href="https://claude.ai/download" target="_blank" rel="noopener noreferrer">
                                Claude Desktop <ExternalLink size={12} aria-hidden="true" />
                              </a>{" "}
                              and sign in to your Claude account.
                            </>
                          )}
                        </p>
                        <button type="button" className="kiln-setup-secondary" onClick={() => void add("claude-desktop")} disabled={adding !== null}>
                          {adding === "claude-desktop" ? <LoaderCircle size={14} className="spin" /> : <Plug size={14} aria-hidden="true" />} Add Kiln to Claude Desktop
                        </button>
                      </>
                    )}
                  </div>
                </li>
                <li className={live ? "done" : inDesktop ? "current" : ""}>
                  <div>
                    <strong>Restart Claude Desktop</strong>
                    {live ? (
                      <p className="kiln-setup-ok"><Check size={16} aria-hidden="true" /> Claude Desktop has loaded Kiln.</p>
                    ) : (
                      <>
                        <p>Claude Desktop only loads Kiln when it starts. Kiln can close it and open it again for you; any reply it&apos;s writing right now stops.</p>
                        <div className="kiln-setup-row">
                          <button type="button" className="kiln-setup-primary" onClick={() => void claudeDesktop("restart")} disabled={!inDesktop || desktopBusy !== null}>
                            {desktopBusy === "restart" ? <LoaderCircle size={14} className="spin" /> : <RotateCcw size={14} aria-hidden="true" />} Restart Claude Desktop for me
                          </button>
                        </div>
                        <p className="kiln-setup-small">Or yourself: right-click Claude&apos;s icon by the clock, choose Quit, and open Claude again.</p>
                        {inDesktop ? (
                          <p className="kiln-setup-waiting" aria-live="polite"><LoaderCircle size={14} className="spin" aria-hidden="true" /> {restarted ? "Claude Desktop is starting. This turns green when it has loaded Kiln…" : "Waiting for Claude Desktop to load Kiln…"}</p>
                        ) : null}
                      </>
                    )}
                  </div>
                </li>
                <li className={live ? "current" : ""}>
                  <div>
                    <strong>Chat in Claude Desktop, not here</strong>
                    <p>Type what you want in Claude Desktop, like you&apos;d ask a friend with calipers. Claude builds it in Kiln, and you watch the part appear in this window. Try:</p>
                    <div className="kiln-setup-prompt">
                      <code>{EXAMPLES[0]}</code>
                      <CopyButton text={EXAMPLES[0]} />
                    </div>
                    <div className="kiln-setup-row">
                      <button type="button" className="kiln-setup-secondary" onClick={() => void claudeDesktop("open")} disabled={!inDesktop || desktopBusy !== null}>
                        {desktopBusy === "open" ? <LoaderCircle size={14} className="spin" /> : <ExternalLink size={14} aria-hidden="true" />} Open Claude Desktop
                      </button>
                    </div>
                  </div>
                </li>
              </ol>
            </div>

            {status?.claudeCode ? (
              <div className="kiln-setup-option">
                <div className="kiln-setup-option-head">
                  <Terminal size={18} aria-hidden="true" />
                  <strong>Claude Code</strong>
                </div>
                {added === "claude-code" ? (
                  <p className="kiln-setup-ok"><Check size={16} aria-hidden="true" /> Kiln is added to Claude Code, in every folder.</p>
                ) : (
                  <>
                    <p>Adds Kiln to Claude Code ({status.claudeCode}) in every folder.{CHAT_ON ? " It also powers the Kiln AI chat inside the editor." : ""}</p>
                    <button type="button" className="kiln-setup-secondary" onClick={() => void add("claude-code")} disabled={adding !== null}>
                      {adding === "claude-code" ? <LoaderCircle size={14} className="spin" /> : <Plug size={14} aria-hidden="true" />} Add Kiln to Claude Code
                    </button>
                  </>
                )}
              </div>
            ) : null}

            <details className="kiln-setup-option kiln-setup-other">
              <summary>
                <strong>Other AI apps</strong> <span>Codex, Cursor, Windsurf, Gemini CLI and other MCP apps</span>
              </summary>
              <p>Add this to the app&apos;s MCP settings, then restart the app:</p>
              <pre className="kiln-setup-code">{config}</pre>
              <CopyButton text={config} label="Copy settings" />
              {status && !status.claudeCode ? (
                <>
                  <p>For Claude Code, run this in a terminal:</p>
                  <pre className="kiln-setup-code">{status.claudeCodeCommand}</pre>
                  <CopyButton text={status.claudeCodeCommand} label="Copy command" />
                </>
              ) : null}
            </details>

            {!inDesktop ? (
            <div className={`kiln-setup-test${reached !== null ? " ok" : ""}`} aria-live="polite">
              {reached !== null ? (
                <p className="kiln-setup-ok">
                  <Check size={16} aria-hidden="true" /> {reachedNow ? "Connected: your AI app just reached Kiln." : "Connected: an AI app has used Kiln since it started."}
                </p>
              ) : (
                <>
                  <p>
                    <LoaderCircle size={14} className="spin" aria-hidden="true" /> <strong>Test it:</strong> in your AI app, ask
                  </p>
                  <div className="kiln-setup-prompt">
                    <code>{TEST_PROMPT}</code>
                    <CopyButton text={TEST_PROMPT} />
                  </div>
                  <p className="kiln-setup-small">This turns green as soon as your AI app reaches Kiln. Keep Kiln running while you use it.</p>
                </>
              )}
            </div>
            ) : null}

            </>
            ) : null}

            {error ? <p className="kiln-setup-error" role="alert">{error}</p> : null}

            {status?.licence.required && status.licence.active ? (
              <p className="kiln-setup-small kiln-setup-licensed">
                <KeyRound size={12} aria-hidden="true" /> Licensed{status.licence.customerName ? ` to ${status.licence.customerName}` : ""} (key ending {status.licence.keyEnd}).{" "}
                <button type="button" className="kiln-setup-link" onClick={() => void licence("deactivate")} disabled={licenceBusy}>
                  Move to another computer
                </button>
                {" · "}
                <a href={KILN_SUPPORT_URL} target="_blank" rel="noopener noreferrer">
                  Support
                </a>
                {" · "}
                <a href={KILN_SOURCE_URL} target="_blank" rel="noopener noreferrer">
                  Source code (AGPL)
                </a>
              </p>
            ) : null}

            <div className="kiln-setup-actions">
              <button type="button" className="kiln-setup-link" onClick={() => { setHandTips(true); setStep("start"); }}>
                Skip for now and build by hand
              </button>
              <button type="button" className="kiln-setup-primary" onClick={() => setStep("start")}>Continue</button>
            </div>
          </div>
        ) : null}

        {step === "start" ? (
          <div className="kiln-setup-body">
            <h2 id="kiln-setup-title">{connected ? "You're ready" : "Start building"}</h2>
            {connected ? (
              <>
                <p className="kiln-setup-lead">Open a new design, then <strong>type your request in {inDesktop ? "Claude Desktop" : "your AI app"}</strong>: it builds the part right here in Kiln. Try one of these, or write your own:</p>
                <ul className="kiln-setup-examples">
                  {EXAMPLES.map((example) => (
                    <li key={example}>
                      <Sparkles size={14} aria-hidden="true" />
                      <span>{example}</span>
                      <CopyButton text={example} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="kiln-setup-lead">You can connect your AI app later with the AI button at the bottom right of the editor, or Connect your AI on the start page. Everything you build by hand works the same.</p>
            )}
            <button type="button" className="kiln-setup-link kiln-setup-toggle" onClick={() => setHandTips(!handTips)} aria-expanded={handTips}>
              <MousePointer2 size={14} aria-hidden="true" /> {handTips ? "Hide" : "Show"} the basics of building by hand
            </button>
            {handTips ? (
              <ol className="kiln-setup-tips">
                {HAND_TIPS.map((tip) => (
                  <li key={tip.title}><strong>{tip.title}.</strong> {tip.body}</li>
                ))}
              </ol>
            ) : null}
            <div className="kiln-setup-actions">
              {CHAT_ON && status?.claudeCode && !locked ? (
                <button type="button" className="kiln-setup-secondary" onClick={() => start(true)}>
                  <MessageSquare size={16} aria-hidden="true" /> Chat inside Kiln
                </button>
              ) : null}
              <button type="button" className="kiln-setup-primary" onClick={() => start(false)}>
                {inEditor ? "Back to my design" : "Open a new design"}
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
