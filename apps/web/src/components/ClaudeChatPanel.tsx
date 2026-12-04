"use client";

import { ImagePlus, LoaderCircle, MessageSquarePlus, SendHorizontal, Settings, Sparkles, Square, Wrench, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { CHAT_DRAFT_KEY, LICENCE_CHANGED_EVENT, OPEN_CHAT_EVENT, openKilnSetup } from "@/components/KilnSetup";
import { DESKTOP_BUILD } from "@/lib/kilnLocalApp";

/**
 * A chat with Claude beside the 3D view. The server route /api/claude-chat runs
 * the Claude Code program signed in on this computer, with the Kiln MCP
 * tools, and streams its reply here. Only shown on this computer: in development and in the desktop package.
 *
 * Pictures can be attached, pasted or dropped onto the chat as references.
 */

const CHAT_ROUTE = "/api/claude-chat";
const SESSION_KEY = "kiln.claudeChat.session";
// Names the folder the chat's pictures are kept in, so Claude can trace one after asking a question about it.
const CHAT_KEY = "kiln.claudeChat.chat";
const OPEN_KEY = "kiln.claudeChat.open";
const EDITOR_IDENTITY_KEY = "kiln.mcp.editorIdentity";
const MAX_IMAGES = 6;
// Claude reads pictures at up to about 1568 px on the long side; larger ones only cost more.
const MAX_IMAGE_SIDE = 1568;

type ToolStep = { id: string; name: string; status: "running" | "ok" | "error"; summary?: string };
type ChatMessage =
  | { role: "user"; text: string; images: string[] }
  | { role: "assistant"; text: string; tools: ToolStep[]; error?: string; pending: boolean; thinking?: boolean; startedAt: number };

// Claude ends a question with "[choices: A | B | C]"; the panel shows those as buttons.
const CHOICES = /\[choices:([^\]]*)\]?\s*$/i;

/** The reply without its choices line, and the choices. While streaming, a half-written line is hidden too. */
function splitChoices(text: string): { body: string; choices: string[] } {
  const start = text.toLowerCase().lastIndexOf("[choices");
  if (start < 0) return { body: text, choices: [] };
  const match = text.slice(start).match(CHOICES);
  const choices = match
    ? match[1].split("|").map((choice) => choice.trim()).filter((choice) => choice && choice.length <= 80).slice(0, 4)
    : [];
  return { body: text.slice(0, start), choices };
}

function readSession(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // Per-tab convenience only.
  }
}

function editorNumber(): number | undefined {
  try {
    const identity = JSON.parse(readSession(EDITOR_IDENTITY_KEY) ?? "null") as { editorNumber?: unknown } | null;
    return typeof identity?.editorNumber === "number" ? identity.editorNumber : undefined;
  } catch {
    return undefined;
  }
}

/** A picture as a data URL Claude accepts: PNG or JPEG, at most MAX_IMAGE_SIDE px on the long side. */
async function prepareImage(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not read the picture.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Screenshots and drawings stay sharp as PNG; photos go as JPEG to keep the upload small.
    if (file.type === "image/png") {
      const png = canvas.toDataURL("image/png");
      if (png.length < 3 * 1024 * 1024) return png;
    }
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    bitmap.close();
  }
}

/** "mcp__kiln__kiln_create_shape" -> "create shape". */
function toolLabel(name: string) {
  return name.replace(/^mcp__kiln__/, "").replace(/^kiln_/, "").replace(/_/g, " ");
}

export function ClaudeChatPanel() {
  const [available, setAvailable] = useState(false);
  // False in a desktop package without an activated licence: the panel then says how to get one.
  const [licensed, setLicensed] = useState(true);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const sessionRef = useRef<string | null>(null);
  const chatRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(window.location.hostname);
    if ((process.env.NODE_ENV === "production" && !DESKTOP_BUILD) || !local) return;
    sessionRef.current = readSession(SESSION_KEY);
    chatRef.current = readSession(CHAT_KEY);
    setOpen(readSession(OPEN_KEY) === "1");
    // An example chosen in Kiln's setup waits in the box, ready to send or change.
    const waiting = readSession(CHAT_DRAFT_KEY);
    if (waiting) {
      setDraft(waiting);
      writeSession(CHAT_DRAFT_KEY, null);
    }
    const check = () =>
      fetch(CHAT_ROUTE, { cache: "no-store" })
        .then(async (response) => {
          setAvailable(response.ok);
          const answer = (await response.json().catch(() => null)) as { licensed?: boolean } | null;
          setLicensed(answer?.licensed !== false);
        })
        .catch(() => setAvailable(false));
    void check();
    window.addEventListener(LICENCE_CHANGED_EVENT, check);
    return () => window.removeEventListener(LICENCE_CHANGED_EVENT, check);
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  // Kiln's setup, finished inside the editor, opens the chat (with an example, when one was picked).
  useEffect(() => {
    const show = (event: Event) => {
      const draftText = (event as CustomEvent<{ draft?: string }>).detail?.draft;
      if (draftText) setDraft(draftText);
      setOpen(true);
      writeSession(OPEN_KEY, "1");
    };
    window.addEventListener(OPEN_CHAT_EVENT, show);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, show);
  }, []);

  const toggle = (next: boolean) => {
    setOpen(next);
    writeSession(OPEN_KEY, next ? "1" : null);
  };

  const updateLast = (change: (message: Extract<ChatMessage, { role: "assistant" }>) => void) => {
    setMessages((current) => {
      const copy = current.slice();
      const last = copy[copy.length - 1];
      if (last?.role !== "assistant") return current;
      const next = { ...last, tools: last.tools.slice() };
      change(next);
      copy[copy.length - 1] = next;
      return copy;
    });
  };

  const addImages = useCallback(
    async (files: Blob[]) => {
      const pictures = files.filter((file) => file.type.startsWith("image/"));
      if (pictures.length === 0) return;
      setImageError(null);
      const room = MAX_IMAGES - images.length;
      if (room <= 0) {
        setImageError(`At most ${MAX_IMAGES} pictures per message.`);
        return;
      }
      if (pictures.length > room) setImageError(`Only the first ${room} were added: at most ${MAX_IMAGES} pictures per message.`);
      const prepared: string[] = [];
      for (const file of pictures.slice(0, room)) {
        try {
          prepared.push(await prepareImage(file));
        } catch {
          setImageError("A picture could not be read. Use PNG, JPEG, GIF or WebP.");
        }
      }
      setImages((current) => [...current, ...prepared].slice(0, MAX_IMAGES));
    },
    [images.length],
  );

  // While Claude works, a clock in the message shows it has not stalled.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  /** Sends the draft, or `reply` (a quick-reply button) instead of it. */
  const send = useCallback(async (reply?: string) => {
    const text = (reply ?? draft).trim();
    if ((!text && images.length === 0) || busy || !licensed) return;
    const sent = images;
    setDraft("");
    setImages([]);
    setImageError(null);
    setBusy(true);
    setMessages((current) => [...current, { role: "user", text, images: sent }, { role: "assistant", text: "", tools: [], pending: true, startedAt: Date.now() }]);

    if (!chatRef.current) {
      chatRef.current = crypto.randomUUID();
      writeSession(CHAT_KEY, chatRef.current);
    }
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch(CHAT_ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          images: sent.length ? sent : undefined,
          sessionId: sessionRef.current ?? undefined,
          chatId: chatRef.current,
          editorNumber: editorNumber(),
        }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || `HTTP ${response.status}`);
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const raw = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf("\n");
          if (!raw.trim()) continue;
          const event = JSON.parse(raw) as Record<string, unknown>;
          switch (event.type) {
            case "session":
              sessionRef.current = String(event.sessionId);
              writeSession(SESSION_KEY, sessionRef.current);
              break;
            case "status":
              updateLast((m) => {
                m.thinking = event.status === "thinking";
              });
              break;
            case "text":
              updateLast((m) => {
                m.thinking = false;
                m.text += String(event.text);
              });
              break;
            case "tool":
              updateLast((m) => {
                // A new tool call starts a new paragraph after any text before it.
                if (m.text && !m.text.endsWith("\n")) m.text += "\n";
                m.tools.push({ id: String(event.id), name: String(event.name), status: "running" });
              });
              break;
            case "tool_result":
              updateLast((m) => {
                const step = m.tools.find((tool) => tool.id === event.id);
                if (step) {
                  step.status = event.ok ? "ok" : "error";
                  step.summary = String(event.summary ?? "");
                }
              });
              break;
            case "done":
              updateLast((m) => {
                m.pending = false;
                if (!event.ok && event.error) m.error = String(event.error);
              });
              break;
            case "error":
              updateLast((m) => {
                m.pending = false;
                m.error = String(event.error);
              });
              break;
          }
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        updateLast((m) => {
          m.error = error instanceof Error ? error.message : String(error);
        });
      }
    } finally {
      updateLast((m) => {
        m.pending = false;
        m.tools.forEach((tool) => {
          if (tool.status === "running") tool.status = "error";
        });
      });
      abortRef.current = null;
      setBusy(false);
    }
  }, [busy, draft, images, licensed]);

  const lastIndex = messages.length - 1;

  const stop = () => abortRef.current?.abort();

  const newChat = () => {
    stop();
    sessionRef.current = null;
    writeSession(SESSION_KEY, null);
    chatRef.current = null;
    writeSession(CHAT_KEY, null);
    setMessages([]);
    setImages([]);
    setImageError(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Keep the editor's own shortcuts out of the text field.
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (files.length === 0) return;
    // A pasted picture is an attachment, not text. Stop the editor's own paste too.
    event.preventDefault();
    event.stopPropagation();
    void addImages(files);
  };

  const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files");
  const onDragOver = (event: DragEvent<HTMLElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
  };
  const onDrop = (event: DragEvent<HTMLElement>) => {
    if (!hasFiles(event)) return;
    // Keep the editor's own file drop (model import) out of the chat.
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    void addImages(Array.from(event.dataTransfer.files));
  };

  if (!available) return null;

  if (!open) {
    return (
      <button type="button" className="claude-chat-launcher" onClick={() => toggle(true)} title="Design with Kiln AI">
        <Sparkles size={18} aria-hidden="true" />
        <span>Kiln AI</span>
      </button>
    );
  }

  return (
    <aside
      className={`claude-chat${dragging ? " dragging" : ""}`}
      aria-label="Claude chat"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className="claude-chat-header">
        <Sparkles size={16} aria-hidden="true" />
        <strong>Kiln AI</strong>
        <span className="claude-chat-hint">Claude</span>
        <button type="button" onClick={() => openKilnSetup("connect")} title="Connect your AI app" aria-label="Connect your AI app">
          <Settings size={16} />
        </button>
        <button type="button" onClick={newChat} title="New chat" aria-label="New chat">
          <MessageSquarePlus size={16} />
        </button>
        <button type="button" onClick={() => toggle(false)} title="Close" aria-label="Close chat">
          <X size={16} />
        </button>
      </header>

      <div className="claude-chat-messages" ref={listRef}>
        {!licensed ? (
          <div className="claude-chat-empty claude-chat-locked">
            <span>Kiln AI needs an activated licence. Enter the key from your purchase email to design by chatting. Building by hand works without one.</span>
            <button type="button" className="kiln-setup-secondary" onClick={() => openKilnSetup("connect")}>
              Enter licence key
            </button>
          </div>
        ) : messages.length === 0 ? (
          <p className="claude-chat-empty">
            Describe what to build or change, for example: <em>“A 60 × 40 mm box with 2 mm walls and a snap lid.”</em> The AI edits this design
            directly, and you can change anything it makes by hand. Attach, paste or drop a sketch or photo to use as a reference.
          </p>
        ) : null}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <div key={index} className="claude-chat-message user">
              {message.images.length > 0 ? (
                <div className="claude-chat-message-images">
                  {message.images.map((src, imageIndex) => (
                    <img key={imageIndex} src={src} alt={`Reference ${imageIndex + 1}`} />
                  ))}
                </div>
              ) : null}
              {message.text}
            </div>
          ) : (
            <div key={index} className="claude-chat-message assistant">
              {message.tools.length > 0 ? (
                <ul className="claude-chat-tools">
                  {message.tools.map((tool) => (
                    <li key={tool.id} className={tool.status} title={tool.summary}>
                      {tool.status === "running" ? <LoaderCircle size={12} className="spin" /> : <Wrench size={12} />}
                      {toolLabel(tool.name)}
                    </li>
                  ))}
                </ul>
              ) : null}
              {(() => {
                const { body, choices } = splitChoices(message.text);
                const running = message.tools.find((tool) => tool.status === "running");
                const seconds = Math.max(0, Math.round((Date.now() - message.startedAt) / 1000));
                const activity = message.thinking ? "Thinking" : running ? toolLabel(running.name) : "Working";
                return (
                  <>
                    {body.trim() ? <div className="claude-chat-text">{body.trim()}</div> : null}
                    {message.pending ? (
                      <div className="claude-chat-status" aria-live="polite">
                        <LoaderCircle size={12} className="spin" aria-hidden="true" />
                        {activity}… {seconds}s
                      </div>
                    ) : null}
                    {choices.length > 0 && index === lastIndex && !busy ? (
                      <div className="claude-chat-choices">
                        {choices.map((choice) => (
                          <button key={choice} type="button" onClick={() => void send(choice)}>
                            {choice}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                );
              })()}
              {message.error ? <div className="claude-chat-error">{message.error}</div> : null}
            </div>
          ),
        )}
      </div>

      {images.length > 0 || imageError ? (
        <div className="claude-chat-attachments">
          {images.map((src, index) => (
            <div key={index} className="claude-chat-attachment">
              <img src={src} alt={`Attached picture ${index + 1}`} />
              <button
                type="button"
                onClick={() => setImages((current) => current.filter((_, other) => other !== index))}
                title="Remove picture"
                aria-label={`Remove picture ${index + 1}`}
              >
                <X size={12} />
              </button>
            </div>
          ))}
          {imageError ? <span className="claude-chat-attachment-error">{imageError}</span> : null}
        </div>
      ) : null}

      <form
        className="claude-chat-input"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          onChange={(event) => {
            void addImages(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className="claude-chat-attach"
          onClick={() => fileRef.current?.click()}
          disabled={images.length >= MAX_IMAGES}
          title="Attach pictures (you can also paste or drop them)"
          aria-label="Attach pictures"
        >
          <ImagePlus size={16} />
        </button>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => event.stopPropagation()}
          onPaste={onPaste}
          placeholder="Ask Claude to design something…"
          rows={2}
          maxLength={8000}
        />
        {busy ? (
          <button type="button" onClick={stop} title="Stop" aria-label="Stop">
            <Square size={16} />
          </button>
        ) : (
          <button type="submit" disabled={!licensed || (!draft.trim() && images.length === 0)} title="Send" aria-label="Send">
            <SendHorizontal size={16} />
          </button>
        )}
      </form>
    </aside>
  );
}
