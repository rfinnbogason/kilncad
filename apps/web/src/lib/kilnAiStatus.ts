/**
 * What the editor's AI button shows. Kiln's MCP server checks in every minute while an AI app has it loaded, so a
 * check-in in the last LIVE_MS means "connected right now". Kiln listed in Claude Desktop's settings without a recent
 * check-in means Claude Desktop has not been restarted since Kiln was added.
 */

export const LIVE_MS = 150_000;

export type AiStatus = {
  claudeDesktop: { installed: boolean; connected: boolean };
  lastClientAt: number | null;
  licence: { required: boolean; active: boolean };
};

export type AiState = "live" | "restart" | "connect" | "licence";

export function aiState(status: AiStatus, now = Date.now()): AiState {
  if (status.licence.required && !status.licence.active) return "licence";
  if (status.lastClientAt !== null && now - status.lastClientAt < LIVE_MS) return "live";
  if (status.claudeDesktop.connected) return "restart";
  return "connect";
}
