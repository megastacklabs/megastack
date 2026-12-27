import test from "node:test"
import assert from "node:assert/strict"
import { sharedCookieDomain } from "../src/lib/cookie-domain"

// a browser ignores a cookie for a domain the answering host is not inside: signing in then does nothing
test("the sign-in cookie is for the domain the website and the API share", () => {
  for (const [web, api, domain] of [
    ["https://app.example.com", "https://api.example.com", "example.com"],
    ["https://example.com", "https://api.example.com", "example.com"],
    ["https://shop.example.com", "https://api.shop.example.com", "shop.example.com"],
    ["https://example.com.tr", "https://api.example.com.tr", "example.com.tr"],
    // nothing to share: the cookie stays with the API's own host
    ["http://localhost:3000", "http://localhost:3001", undefined],
    ["http://192.168.1.10:3000", "http://192.168.1.10:3001", undefined],
    ["https://example.com", "https://api.other.com", undefined],
  ] as const) {
    assert.equal(sharedCookieDomain(web, api), domain, `${web} + ${api}`)
  }
})
