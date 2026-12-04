"use client";

import { ArrowRight, Plug, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { CHAT_DRAFT_KEY, CHAT_OPEN_KEY, openKilnSetup } from "@/components/KilnSetup";
import { inEditorChatEnabled } from "@/lib/kilnFeatures";
import { DESKTOP_BUILD } from "@/lib/kilnLocalApp";

/** Without the in-editor chat (desktop package until approved), an example is copied for the buyer's own AI app. */
const CHAT_ON = inEditorChatEnabled(DESKTOP_BUILD);

/**
 * The top of Kiln's start page, in Kiln Studio's look: what Kiln is in one line, a new design, and
 * three parts to try with the AI. A picked example opens a new design with the Kiln AI chat open and
 * the request waiting in its box (the same hand-over the setup uses). English only, like the setup.
 */

const TRY = [
  { label: "Wall hook", detail: "20 mm towel rail, two screw holes", prompt: "Build a wall hook for a 20 mm towel rail, with two screw holes." },
  { label: "Bottle cap", detail: "40 mm, screws onto the neck", prompt: "Build a 40 mm round cap that screws onto a bottle neck." },
  { label: "Phone stand", detail: "holds the phone at 60°", prompt: "Build a phone stand that holds the phone at 60°." },
];

function remember(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Without storage the design still opens; the chat just starts empty.
  }
}

export function KilnHero({ onCreate }: { onCreate: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);

  function tryExample(prompt: string, label: string) {
    if (!CHAT_ON) {
      void navigator.clipboard?.writeText(prompt).catch(() => undefined);
      setCopied(label);
      return;
    }
    remember(CHAT_OPEN_KEY, "1");
    remember(CHAT_DRAFT_KEY, prompt);
    onCreate();
  }

  return (
    <section className="kiln-hero" aria-labelledby="kiln-hero-title">
      <div className="kiln-hero-text">
        <p className="kiln-hero-kicker">Kiln Studio</p>
        <h1 id="kiln-hero-title">
          Describe it. <span>Fire it.</span>
        </h1>
        <p className="kiln-hero-lead">
          Tell your AI what the part has to do, watch it build in Kiln, then fix any size by hand. Every measurement is real millimetres, ready for your
          printer.
        </p>
        <div className="kiln-hero-actions">
          <button type="button" className="kiln-hero-primary" onClick={onCreate}>
            <Plus size={18} strokeWidth={2.6} aria-hidden="true" /> New design
          </button>
          <button type="button" className="kiln-hero-secondary" onClick={() => openKilnSetup("connect")}>
            <Plug size={16} aria-hidden="true" /> Connect your AI
          </button>
        </div>
        <div className="kiln-hero-try">
          <span className="kiln-hero-try-label">
            <Sparkles size={14} aria-hidden="true" /> Try one
          </span>
          <ul>
            {TRY.map((example) => (
              <li key={example.label}>
                <button type="button" onClick={() => tryExample(example.prompt, example.label)}>
                  <strong>{example.label}</strong>
                  <span>{example.detail}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {copied ? (
            <p className="kiln-hero-copied" role="status">
              Copied the {copied.toLowerCase()} request. Open a new design, then paste it into Claude Desktop or your AI app.
            </p>
          ) : null}
        </div>
      </div>

      <svg className="kiln-hero-art" viewBox="0 0 420 300" role="img" aria-label="A wall bracket drawn on Kiln's build plate, with its sizes">
        <g className="kiln-hero-plate" aria-hidden="true">
          <path d="M20 200 L210 105 L400 200 L210 295 Z" />
          <path d="M67 176 L257 271 M115 152 L305 247 M162 129 L352 223 M67 224 L257 129 M115 247 L305 152 M162 271 L352 176" />
        </g>
        <g className="kiln-hero-part">
          <path className="top" d="M120 190 L215 238 L285 203 L190 155 Z" />
          <path className="side-a" d="M120 190 L215 238 L215 252 L120 204 Z" />
          <path className="side-b" d="M215 238 L285 203 L285 217 L215 252 Z" />
          <path className="wall" d="M190 155 L285 203 L285 95 L190 47 Z" />
          <path className="top" d="M190 47 L285 95 L298 88 L203 40 Z" />
          <path className="side-b" d="M285 95 L298 88 L298 196 L285 203 Z" />
          <path className="rib" d="M276 198 L276 138 L228 222 Z" />
          <ellipse className="hole" cx="160" cy="194" rx="10" ry="5.5" />
          <ellipse className="hole" cx="222" cy="225" rx="10" ry="5.5" />
          <ellipse className="hole" cx="214" cy="88" rx="7" ry="10" />
          <ellipse className="hole" cx="248" cy="105" rx="7" ry="10" />
        </g>
        <g className="kiln-hero-dims" aria-hidden="true">
          <path d="M114 207 L209 255 M114 202 L114 212 M209 250 L209 260" />
          <text x="140" y="250">60.0</text>
          <path d="M306 95 L306 203 M301 95 L311 95 M301 203 L311 203" />
          <text x="314" y="154">45.0</text>
          <path d="M150 194 L104 194" />
          <text x="66" y="198" className="small">Ø5.2</text>
        </g>
      </svg>
    </section>
  );
}
