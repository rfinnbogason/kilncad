/**
 * The in-editor Kiln AI chat starts the buyer's own Claude Code on their Claude plan. Anthropic's terms don't allow
 * that in a paid third-party product without its written approval (requested 2026-12-03), so the desktop package
 * ships with the chat off until that approval arrives. Then set this to true and release an update: installed
 * copies get the chat through Kiln's updater. Development servers keep the chat for testing.
 *
 * Connecting the buyer's own AI app over MCP (Claude Desktop, Claude Code, Codex, ...) needs no approval and stays on.
 */
export const IN_EDITOR_CHAT_APPROVED = false;

/** Whether the in-editor chat is offered: everywhere but the desktop package, and there once approved. */
export function inEditorChatEnabled(desktopPackage: boolean) {
  return !desktopPackage || IN_EDITOR_CHAT_APPROVED;
}
