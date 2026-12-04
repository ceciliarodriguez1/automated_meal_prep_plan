// The checks that each request passes before the app sees it. proxy.ts runs them.
// The app has no login: it is made for one computer. These checks keep it that way.
//
//   1. Host        The request must be addressed to this computer by name ("localhost",
//                  "127.0.0.1"). A page on another site that points its own name at this
//                  computer (DNS rebinding) sends its own name here, and is refused.
//   2. Origin      A request to /api must come from a page of this app. A page of another
//                  site, open in the same browser, is refused.
//   3. Size        A request body has a largest size for its route.

/** The names by which this computer reaches itself. No other name is served. */
const OWN_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const KB = 1024;
const MB = 1024 * KB;

/** The largest request body, by route. The first prefix that matches is used. */
const BODY_LIMITS: Array<[prefix: string, bytes: number]> = [
  ["/api/recipes/import/file", 51 * MB], // one PDF of 50 MB at most, and the form around it
  ["/api/pictures/", 2 * MB], // a picture and the image it was cut from
  ["/api/household/", 1 * MB], // a person can carry a small picture
  ["/api/", 256 * KB], // text only
];
/** A page takes no body. */
const PAGE_BODY_LIMIT = 64 * KB;

export interface Refusal {
  status: number;
  error: string;
}

/** The host name of a Host header, without the port: "localhost:3000" gives "localhost". */
export function hostName(host: string | null): string {
  const value = (host ?? "").trim().toLowerCase();
  if (value.startsWith("[")) return value.slice(0, value.indexOf("]") + 1);
  return value.split(":")[0];
}

export function bodyLimit(pathname: string): number {
  return BODY_LIMITS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? PAGE_BODY_LIMIT;
}

/** null when the request can go on, or the answer to give in its place. */
export function checkRequest(method: string, pathname: string, headers: { get(name: string): string | null }): Refusal | null {
  const host = (headers.get("host") ?? "").trim().toLowerCase();
  if (!OWN_HOSTS.has(hostName(host))) return { status: 403, error: "This app answers only on this computer, at localhost." };

  if (pathname.startsWith("/api/")) {
    // A browser says where a request comes from. A page of this app says "same-origin";
    // an address typed by hand says "none".
    const site = headers.get("sec-fetch-site");
    if (site !== null && site !== "same-origin" && site !== "none") return { status: 403, error: "This request came from another site." };
    const origin = headers.get("origin");
    if (origin !== null) {
      let from = "";
      try {
        from = new URL(origin).host.toLowerCase();
      } catch {
        /* "null", or not an address: refused below */
      }
      if (from !== host) return { status: 403, error: "This request came from another site." };
    }
  }

  const upper = method.toUpperCase();
  if (upper !== "GET" && upper !== "HEAD" && upper !== "OPTIONS") {
    const length = headers.get("content-length");
    // A body with no stated size cannot be checked before it is read.
    if (length === null && headers.get("transfer-encoding") !== null) return { status: 411, error: "The request must say how large it is." };
    const bytes = Number(length ?? 0);
    if (!Number.isFinite(bytes) || bytes < 0 || bytes > bodyLimit(pathname)) return { status: 413, error: "The request is too large." };
  }
  return null;
}

/** The headers that go on each answer. They tell the browser what a page of this app can do. */
export function securityHeaders(dev: boolean): Array<{ key: string; value: string }> {
  const policy = [
    "default-src 'self'",
    // Next.js starts each page with small scripts written into it. In development React also needs eval.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", // the pictures of the household are kept as data
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: policy },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
