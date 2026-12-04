import { describe, expect, it } from "vitest";
import { bodyLimit, checkRequest, hostName, securityHeaders } from "@/lib/request-guard";
import { assertPublicLink, cleanUrl, isPrivateAddress } from "@/lib/import-recipe";

const headers = (values: Record<string, string>) => new Headers(values);
const own = { host: "localhost:3000" };

describe("the checks before each request", () => {
  it("reads the name of a Host header", () => {
    expect(hostName("localhost:3000")).toBe("localhost");
    expect(hostName("[::1]:3000")).toBe("[::1]");
    expect(hostName(null)).toBe("");
  });

  it("serves only the names of this computer", () => {
    for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "LOCALHOST"]) expect(checkRequest("GET", "/", headers({ host }))).toBeNull();
    // A name that another site points at this computer (DNS rebinding), and the address on the network.
    for (const host of ["evil.example:3000", "192.168.1.20:3000", "localhost.evil.example", ""]) {
      expect(checkRequest("GET", "/api/plans", headers({ host }))?.status).toBe(403);
    }
  });

  it("refuses a request to a route from another site", () => {
    expect(checkRequest("POST", "/api/plans/1/pick", headers({ ...own, origin: "http://localhost:3000", "sec-fetch-site": "same-origin", "content-length": "20" }))).toBeNull();
    expect(checkRequest("GET", "/api/plans", headers({ ...own, "sec-fetch-site": "none" }))).toBeNull();
    // A program on this computer that is not a browser sends neither header.
    expect(checkRequest("GET", "/api/plans", headers(own))).toBeNull();
    const others: Array<Record<string, string>> = [
      { origin: "https://evil.example" },
      { origin: "null" },
      { origin: "http://localhost:8080" }, // another program on this computer
      { "sec-fetch-site": "cross-site" },
      { "sec-fetch-site": "same-site" },
    ];
    for (const from of others) {
      expect(checkRequest("POST", "/api/plans/1/pick", headers({ ...own, ...from, "content-length": "20" }))?.status).toBe(403);
    }
    // A link on another site can still open a page: a page changes nothing.
    expect(checkRequest("GET", "/recipes", headers({ ...own, "sec-fetch-site": "cross-site" }))).toBeNull();
  });

  it("has a largest body for each route", () => {
    expect(bodyLimit("/api/recipes/import/file")).toBeGreaterThan(50 * 1024 * 1024);
    expect(bodyLimit("/api/plans/generate")).toBe(256 * 1024);
    expect(checkRequest("POST", "/api/plans/generate", headers({ ...own, "content-length": "300000" }))?.status).toBe(413);
    expect(checkRequest("PUT", "/api/pictures/1", headers({ ...own, "content-length": "1200000" }))).toBeNull();
    expect(checkRequest("PUT", "/api/pictures/1", headers({ ...own, "content-length": "3000000" }))?.status).toBe(413);
    expect(checkRequest("POST", "/api/recipes/import/file", headers({ ...own, "content-length": String(60 * 1024 * 1024) }))?.status).toBe(413);
    expect(checkRequest("POST", "/api/plans/generate", headers({ ...own, "transfer-encoding": "chunked" }))?.status).toBe(411);
    expect(checkRequest("DELETE", "/api/household/people/2", headers(own))).toBeNull();
  });

  it("sends headers that keep a page to its own code", () => {
    const policy = (dev: boolean) => securityHeaders(dev).find((header) => header.key === "Content-Security-Policy")!.value;
    expect(policy(false)).toContain("frame-ancestors 'none'");
    expect(policy(false)).not.toContain("unsafe-eval");
    expect(policy(true)).toContain("unsafe-eval");
    expect(securityHeaders(false).map((header) => header.key)).toContain("X-Frame-Options");
  });
});

describe("a link for the recipe import must be public", () => {
  it("knows the addresses that are not public", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "not an address"]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
    for (const address of ["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) expect(isPrivateAddress(address), address).toBe(false);
  });

  it("refuses a link to this computer or to a private network", () => {
    for (const bad of [
      "http://localhost:3000/api/plans", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://192.168.1.1/admin",
      "http://169.254.169.254/latest", "http://router/", "http://printer.local/", "http://nas.lan/", "http://app.localhost/", "https://user:pass@food.example/",
    ]) {
      expect(() => cleanUrl(bad), bad).toThrow(/public internet|user name/);
    }
    expect(cleanUrl("https://93.184.216.34/recipe")).toBe("https://93.184.216.34/recipe");
  });

  it("refuses a public name that points at a private address", async () => {
    await expect(assertPublicLink("https://food.example/soup", async () => ["93.184.216.34"])).resolves.toBeUndefined();
    await expect(assertPublicLink("https://rebind.example/soup", async () => ["127.0.0.1"])).rejects.toThrow("public internet");
    await expect(assertPublicLink("https://rebind.example/soup", async () => ["93.184.216.34", "10.0.0.5"])).rejects.toThrow("public internet");
    await expect(assertPublicLink("https://rebind.example/soup", async () => ["::ffff:192.168.0.1"])).rejects.toThrow("public internet");
    await expect(assertPublicLink("https://gone.example/soup", async () => { throw new Error("ENOTFOUND"); })).rejects.toThrow("was not found");
    await expect(assertPublicLink("http://127.0.0.1/soup")).rejects.toThrow("public internet");
  });
});
