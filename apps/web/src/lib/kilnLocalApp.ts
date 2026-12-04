/**
 * Whether this server is Kiln running on the user's own computer, where the MCP bridge, the
 * setup and the in-editor chat may run: a development server, or the desktop package.
 *
 * The desktop package is a production build started by its launcher with KILN_DESKTOP=1 and
 * HOSTNAME bound to the loopback address. Both are required: a production server that listens
 * on the network (the Docker image, a NAS) must never offer the chat, which spends the owner's
 * Claude plan, even when someone sets KILN_DESKTOP there by mistake.
 */

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function isDesktopServer(env: NodeJS.ProcessEnv = process.env) {
  return env.KILN_DESKTOP === "1" && LOOPBACK_HOSTS.has((env.HOSTNAME ?? "").trim());
}

/** A development server, or the desktop package on this computer. */
export function runsOnThisComputer(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV !== "production" || isDesktopServer(env);
}

/** In the browser: built as the desktop package (inlined at build time). */
export const DESKTOP_BUILD = process.env.NEXT_PUBLIC_KILN_DESKTOP === "true";
