import { describe, expect, it } from "vitest";
import { aiState, LIVE_MS, type AiStatus } from "@/lib/kilnAiStatus";

const now = 1_000_000_000;
const base: AiStatus = { claudeDesktop: { installed: true, connected: false }, lastClientAt: null, licence: { required: true, active: true } };

describe("the editor's AI button", () => {
  it("asks for the licence first when the desktop package has none", () => {
    expect(aiState({ ...base, lastClientAt: now, licence: { required: true, active: false } }, now)).toBe("licence");
  });

  it("shows connected while an AI app checked in recently", () => {
    expect(aiState({ ...base, lastClientAt: now - 60_000 }, now)).toBe("live");
    expect(aiState({ ...base, licence: { required: false, active: false }, lastClientAt: now - 1000 }, now)).toBe("live");
  });

  it("asks for a restart when Kiln is in Claude Desktop's settings but nothing checked in", () => {
    expect(aiState({ ...base, claudeDesktop: { installed: true, connected: true } }, now)).toBe("restart");
    expect(aiState({ ...base, claudeDesktop: { installed: true, connected: true }, lastClientAt: now - LIVE_MS }, now)).toBe("restart");
  });

  it("offers to connect when no AI app has Kiln", () => {
    expect(aiState(base, now)).toBe("connect");
    expect(aiState({ ...base, lastClientAt: now - LIVE_MS - 1 }, now)).toBe("connect");
  });
});
