const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Whether the Host header the browser sent names this computer. Defends against DNS rebinding: a website
 * can point its own name at 127.0.0.1, and the browser then treats Kiln's server as that site, sends no
 * Origin on a GET and calls it same-origin. request.url can't tell, because the server builds it from its
 * own bind address, but the Host header still carries the website's name. No Host header (tests, some
 * non-browser clients) is left to the other checks.
 */
export function hostHeaderIsLocal(request: Request) {
  const host = request.headers.get("host");
  if (!host) return true;
  try {
    return LOCAL_HOSTS.has(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

export function isLocalRequest(request: Request) {
  const requestUrl = new URL(request.url);
  if (!LOCAL_HOSTS.has(requestUrl.hostname) || !hostHeaderIsLocal(request)) {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      // Compare the port, not the whole origin: Next's dev server reports
      // request.url as "localhost" even when the browser actually connected
      // over 127.0.0.1 (or [::1]), so a page opened at that address always
      // failed this check even though it is the same loopback server.
      if (originUrl.port !== requestUrl.port || !LOCAL_HOSTS.has(originUrl.hostname)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "none";
}
