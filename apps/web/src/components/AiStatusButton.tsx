"use client";

import { Check, ClipboardCopy, Plug, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { openKilnSetup } from "@/components/KilnSetup";
import { aiState, type AiState as State, type AiStatus as Status } from "@/lib/kilnAiStatus";
import { inEditorChatEnabled } from "@/lib/kilnFeatures";
import { DESKTOP_BUILD } from "@/lib/kilnLocalApp";
import { EXAMPLE_PROMPTS } from "@/lib/kilnSetupPrompts";

// Where the in-editor chat exists (a dev server), its launcher holds the bottom-right corner: sit beside it.
const BESIDE_CHAT = inEditorChatEnabled(DESKTOP_BUILD);

/**
 * The AI button in the editor: always there, so connecting an AI app is never hidden behind a closed welcome
 * window. Its light says whether an AI app has Kiln loaded right now (Kiln's MCP server checks in every minute),
 * and its panel says what to do next: connect, restart Claude Desktop, or type a request in the AI app.
 *
 * It shows only where the setup works (Kiln on this computer: the desktop package or a dev server). English only,
 * like the setup.
 */

const SEEN_TIP_KEY = "kiln.aiButton.tipSeen";

const LABEL: Record<State, string> = {
  live: "AI connected",
  restart: "Restart Claude Desktop",
  connect: "Connect your AI",
  licence: "AI: licence needed",
};

export function AiStatusButton() {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shownTip = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/kiln-setup?quick=1", { cache: "no-store" });
      if (response.ok) setStatus((await response.json()) as Status);
    } catch {
      // Offline or not this computer: the button stays as it was.
    }
  }, []);

  useEffect(() => {
    const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);
    if (!local) return;
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const state = status ? aiState(status) : null;

  // The first time Kiln sees a connected AI app in the editor, open the panel once: it says where to type.
  useEffect(() => {
    if (state !== "live" || shownTip.current) return;
    shownTip.current = true;
    try {
      if (window.localStorage.getItem(SEEN_TIP_KEY)) return;
      window.localStorage.setItem(SEEN_TIP_KEY, "1");
    } catch {
      return;
    }
    setOpen(true);
  }, [state]);

  if (!state) return null;
  const example = EXAMPLE_PROMPTS[0];

  return (
    <div className={`ai-status${BESIDE_CHAT ? " beside-chat" : ""}`}>
      <button
        type="button"
        className={`ai-status-button ${state}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={state === "live" ? "Your AI app has Kiln loaded. Type your request there." : "Connect your AI app to Kiln"}
      >
        <span className="ai-status-light" aria-hidden="true" />
        {state === "live" ? <Sparkles size={14} aria-hidden="true" /> : <Plug size={14} aria-hidden="true" />}
        {LABEL[state]}
      </button>
      {open ? (
        <div className="ai-status-panel" role="dialog" aria-label="Your AI app">
          <button type="button" className="ai-status-close" onClick={() => setOpen(false)} aria-label="Close">
            <X size={16} />
          </button>
          {state === "live" ? (
            <>
              <strong>Your AI app is connected</strong>
              <p>
                Type your request <b>in {status?.claudeDesktop.connected ? "Claude Desktop" : "your AI app"}</b>, not in Kiln. It builds the part right here, in the design you have open, and you
                can change any size by hand afterwards.
              </p>
              <div className="ai-status-prompt">
                <code>{example}</code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(example).then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1800);
                    });
                  }}
                >
                  {copied ? <Check size={14} aria-hidden="true" /> : <ClipboardCopy size={14} aria-hidden="true" />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </>
          ) : state === "restart" ? (
            <>
              <strong>One step left: restart Claude Desktop</strong>
              <p>Kiln is in Claude Desktop&apos;s settings, but Claude Desktop only loads Kiln when it starts. Restart it, then type your request there.</p>
            </>
          ) : state === "licence" ? (
            <>
              <strong>Activate your licence to use your AI</strong>
              <p>Building by hand is free. Connecting an AI app needs the licence key from your purchase email (it starts with KILN-).</p>
            </>
          ) : (
            <>
              <strong>Build with your own AI</strong>
              <p>Connect the AI app you already use, like Claude Desktop. You then describe a part there, and it builds in Kiln while you watch.</p>
            </>
          )}
          <button type="button" className="ai-status-action" onClick={() => { setOpen(false); openKilnSetup("connect"); }}>
            {state === "live" ? "AI settings" : state === "restart" ? "Restart Claude Desktop" : state === "licence" ? "Enter licence key" : "Connect your AI"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
