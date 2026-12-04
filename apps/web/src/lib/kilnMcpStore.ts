import type {
  KilnMcpCommand,
  KilnMcpCommandName,
  KilnMcpCommandResult,
  KilnMcpEditorSummary,
} from "@/lib/kilnMcpProtocol";
import { KILN_MCP_STALE_MS } from "@/lib/kilnMcpProtocol";

type PendingCommand = {
  editorId: string;
  resolve: (value: KilnMcpCommandResult) => void;
  timer: ReturnType<typeof setTimeout>;
};

type PollWaiter = {
  resolve: (command: KilnMcpCommand | null) => void;
  timer: ReturnType<typeof setTimeout>;
  signal?: AbortSignal;
  onAbort?: () => void;
};

type KilnMcpStore = {
  editors: Map<string, KilnMcpEditorSummary>;
  queues: Map<string, KilnMcpCommand[]>;
  pending: Map<string, PendingCommand>;
  pollWaiters: Map<string, PollWaiter>;
  /** When an AI app last used the bridge (any MCP client call), for Kiln's setup to see it connected. */
  lastClientAt?: number;
};

declare global {
  // eslint-disable-next-line no-var
  var __kilnMcpStore: KilnMcpStore | undefined;
}

function store() {
  const state = globalThis.__kilnMcpStore ??= {
    editors: new Map<string, KilnMcpEditorSummary>(),
    queues: new Map<string, KilnMcpCommand[]>(),
    pending: new Map<string, PendingCommand>(),
    pollWaiters: new Map<string, PollWaiter>(),
  };
  // Development hot reload can preserve a store created before pollWaiters
  // existed. Initialize it lazily so an already-open editor keeps working.
  state.pollWaiters ??= new Map<string, PollWaiter>();
  return state;
}

function createCommandId() {
  return globalThis.crypto?.randomUUID?.() ?? `kiln-mcp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function settlePollWaiter(
  state: KilnMcpStore,
  editorId: string,
  waiter: PollWaiter,
  command: KilnMcpCommand | null,
) {
  if (state.pollWaiters.get(editorId) !== waiter) return false;
  state.pollWaiters.delete(editorId);
  clearTimeout(waiter.timer);
  if (waiter.signal && waiter.onAbort) {
    waiter.signal.removeEventListener("abort", waiter.onAbort);
  }
  waiter.resolve(command);
  return true;
}

function prune(current = Date.now()) {
  const state = store();
  for (const [editorId, editor] of state.editors) {
    if (state.pollWaiters.has(editorId) || current - editor.lastSeen <= KILN_MCP_STALE_MS) {
      continue;
    }
    state.editors.delete(editorId);
    state.queues.delete(editorId);
    for (const [commandId, pending] of state.pending) {
      if (pending.editorId !== editorId) {
        continue;
      }
      clearTimeout(pending.timer);
      state.pending.delete(commandId);
      pending.resolve({
        commandId,
        ok: false,
        error: `Kiln editor ${editor.editorNumber} is no longer open`,
        completedAt: current,
      });
    }
  }
}

/** An AI app just used the bridge. */
export function noteKilnMcpClient(at = Date.now()) {
  store().lastClientAt = at;
}

/** When an AI app last used the bridge, or null since the server started. */
export function lastKilnMcpClientAt() {
  return store().lastClientAt ?? null;
}

export function registerKilnMcpEditor(editor: Omit<KilnMcpEditorSummary, "lastSeen">) {
  const current = Date.now();
  prune(current);
  const state = store();
  state.editors.set(editor.editorId, { ...editor, lastSeen: current });
  state.queues.set(editor.editorId, state.queues.get(editor.editorId) ?? []);
}

export function listKilnMcpEditors() {
  prune();
  return [...store().editors.values()].sort((a, b) => a.editorNumber - b.editorNumber);
}

export function pollKilnMcpCommand(editorId: string) {
  prune();
  const queue = store().queues.get(editorId);
  return queue?.shift() ?? null;
}

export function waitForKilnMcpCommand(
  editorId: string,
  { timeoutMs, signal }: { timeoutMs: number; signal?: AbortSignal },
) {
  const state = store();
  const current = Date.now();
  const editor = state.editors.get(editorId);
  if (editor) state.editors.set(editorId, { ...editor, lastSeen: current });
  prune(current);
  const queued = state.queues.get(editorId)?.shift();
  if (queued) return Promise.resolve(queued);
  if (signal?.aborted) return Promise.resolve(null);

  const existing = state.pollWaiters.get(editorId);
  if (existing) settlePollWaiter(state, editorId, existing, null);

  return new Promise<KilnMcpCommand | null>((resolve) => {
    let waiter: PollWaiter;
    const timer = setTimeout(() => settlePollWaiter(state, editorId, waiter, null), Math.max(1_000, Math.min(timeoutMs, 30_000)));
    const onAbort = () => settlePollWaiter(state, editorId, waiter, null);
    waiter = { resolve, timer, signal, onAbort };
    state.pollWaiters.set(editorId, waiter);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function completeKilnMcpCommand(editorId: string, result: KilnMcpCommandResult) {
  const state = store();
  const pending = state.pending.get(result.commandId);
  if (!pending || pending.editorId !== editorId) {
    return false;
  }
  clearTimeout(pending.timer);
  state.pending.delete(result.commandId);
  pending.resolve({ ...result, completedAt: result.completedAt ?? Date.now() });
  return true;
}

export function dispatchKilnMcpCommand({
  editorId,
  editorNumber,
  action,
  params = {},
  timeoutMs = 15000,
}: {
  editorId?: string;
  editorNumber?: number;
  action: KilnMcpCommandName;
  params?: Record<string, unknown>;
  timeoutMs?: number;
}) {
  prune();
  const state = store();
  const editor =
    (editorId ? state.editors.get(editorId) : null) ??
    (typeof editorNumber === "number" ? [...state.editors.values()].find((candidate) => candidate.editorNumber === editorNumber) : null);
  if (!editor) {
    return Promise.resolve({
      commandId: "",
      ok: false,
      error: typeof editorNumber === "number" ? `No open Kiln editor ${editorNumber}` : "No matching open Kiln editor",
      completedAt: Date.now(),
    } satisfies KilnMcpCommandResult);
  }

  const command: KilnMcpCommand = {
    id: createCommandId(),
    action,
    params,
    createdAt: Date.now(),
  };
  const waiter = state.pollWaiters.get(editor.editorId);
  if (!waiter || !settlePollWaiter(state, editor.editorId, waiter, command)) {
    const queue = state.queues.get(editor.editorId) ?? [];
    queue.push(command);
    state.queues.set(editor.editorId, queue);
  }

  return new Promise<KilnMcpCommandResult>((resolve) => {
    const timer = setTimeout(() => {
      state.pending.delete(command.id);
      resolve({
        commandId: command.id,
        ok: false,
        error: `Timed out waiting for Kiln editor ${editor.editorNumber}`,
        completedAt: Date.now(),
      });
    }, Math.max(1000, Math.min(timeoutMs, 60000)));
    state.pending.set(command.id, { editorId: editor.editorId, resolve, timer });
  });
}
