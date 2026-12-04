import { describe, expect, it } from "vitest";
import { isDesktopServer, runsOnThisComputer } from "@/lib/kilnLocalApp";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("where the AI connection and the chat may run", () => {
  it("runs on a development server", () => {
    expect(runsOnThisComputer(env({ NODE_ENV: "development" }))).toBe(true);
  });

  it("stays off in an ordinary production build", () => {
    expect(runsOnThisComputer(env({ NODE_ENV: "production" }))).toBe(false);
    expect(runsOnThisComputer(env({ NODE_ENV: "production", HOSTNAME: "127.0.0.1" }))).toBe(false);
  });

  it("runs in the desktop package bound to this computer", () => {
    for (const host of ["127.0.0.1", "localhost", "::1"]) {
      expect(runsOnThisComputer(env({ NODE_ENV: "production", KILN_DESKTOP: "1", HOSTNAME: host }))).toBe(true);
    }
  });

  it("stays off when a desktop server listens on the network", () => {
    for (const host of ["0.0.0.0", "", "192.168.1.20", "my-nas"]) {
      expect(isDesktopServer(env({ NODE_ENV: "production", KILN_DESKTOP: "1", HOSTNAME: host }))).toBe(false);
    }
    expect(runsOnThisComputer(env({ NODE_ENV: "production", KILN_DESKTOP: "1" }))).toBe(false);
    expect(runsOnThisComputer(env({ NODE_ENV: "production", KILN_DESKTOP: "true", HOSTNAME: "127.0.0.1" }))).toBe(false);
  });
});
