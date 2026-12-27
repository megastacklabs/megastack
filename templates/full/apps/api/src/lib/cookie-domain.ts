/**
 * The `Domain` of the session cookie: the part the website's and the API's host names share, read from the right.
 *
 *   app.example.com + api.example.com   ->  example.com
 *
 * The API sets the cookie and the website must receive it. A browser ignores a `Domain` that the answering host (the API)
 * is not inside, so the website's own host name is wrong whenever the website is on a subdomain.
 * Nothing shared, one name alone (localhost) or an address of numbers: no `Domain`, the cookie stays with the API's host.
 * Two different sites under one public ending (a.com.tr, b.com.tr) cannot share a cookie at all.
 */
export function sharedCookieDomain(webUrl: string, apiUrl: string): string | undefined {
  // "api.example.com" -> ["com", "example", "api"]
  const [web, api] = [webUrl, apiUrl].map((url) => new URL(url).hostname.split(".").reverse()) as [string[], string[]]
  let same = 0
  while (same < web.length && web[same] === api[same]) same++
  // at least two parts ("example.com"), and not an IP address (its "last part" is a number)
  return same >= 2 && !/^\d+$/.test(web[0]!) ? web.slice(0, same).reverse().join(".") : undefined
}
