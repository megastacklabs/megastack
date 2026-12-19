/**
 * The sandbox, tried by hand: what does iyzico really answer?
 *
 *   pnpm --filter @workspace/payments try-sandbox [card]                 start a 3D Secure payment with a test card
 *   pnpm --filter @workspace/payments try-sandbox lookup <paymentId>     ask about a payment
 *   pnpm --filter @workspace/payments try-sandbox refund <id> <amount>   send a line's money back
 *
 * Invented buyer, iyzico's published test cards (5528790000000008 pays, 4111111111111129 is declined; SMS code 283126),
 * sandbox keys from .env. Never run it with live keys or a real card.
 */
import { createServer } from "node:http"
import { randomUUID } from "node:crypto"
import { createIyzico, IyzicoUnreachable } from "../src/index"

const { IYZICO_API_KEY: apiKey, IYZICO_SECRET_KEY: secretKey } = process.env
if (!apiKey || !secretKey) throw new Error("No iyzico keys in .env")
if (!apiKey.startsWith("sandbox-")) throw new Error("These are not sandbox keys")

const logged: typeof fetch = async (url, init) => {
  const response = await fetch(url, init)
  const text = await response.text()
  console.log(`<- ${response.status} ${new URL(String(url)).pathname} ${text.replace(/"threeDSHtmlContent":"[^"]*"/, '"threeDSHtmlContent":"…"').replace(/"itemTransactions":\[.*\],/, "")}`)
  return new Response(text)
}
const iyzico = createIyzico({ apiKey, secretKey, baseUrl: "https://sandbox-api.iyzipay.com" }, logged)
const say = (what: string, work: Promise<unknown>) =>
  work.then((result) => console.log(`=> ${what}: ${JSON.stringify(result)}`)).catch((error) => console.log(`=> ${what}: ${error instanceof IyzicoUnreachable ? "unreachable " : ""}${String(error)}`))

const [command = "5528790000000008", first, second] = process.argv.slice(2)
if (command === "lookup") await say("lookup", iyzico.lookup(first!))
else if (command === "refund") await say("refund", iyzico.refund({ transactionId: first!, amount: second!, ref: randomUUID() }))
else {
  const port = 3001
  const orderId = randomUUID()
  const started = await iyzico.start({
    orderId,
    amount: "60.40",
    locale: "en",
    callbackUrl: `http://localhost:${port}/api/v1/payments/iyzico/callback`,
    card: { holder: "Test Buyer", number: command, expiry: "12/30", cvc: "123" },
    buyer: { id: "try-1", firstName: "Test", lastName: "Buyer", email: "buyer@example.com", phone: "05321234567", address: "Test Street 1", city: "Istanbul" },
    items: [
      { id: "line-1", name: "Test item", price: "10.50" },
      { id: "line-2", name: "Another item", price: "49.90" },
    ],
  })
  if (!started.ok) console.log(`=> refused at the start: ${started.code}`)
  else {
    await say("lookup before the bank page", iyzico.lookup(started.paymentId))
    createServer((request, response) => {
      let body = ""
      request.on("data", (chunk) => (body += chunk))
      request.on("end", () => {
        if (request.method === "GET") return response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(started.html)
        const fields = Object.fromEntries(new URLSearchParams(body))
        console.log(`** return: ${request.url} fields: ${Object.keys(fields).join(", ")} status=${fields.status} mdStatus=${fields.mdStatus}`)
        console.log(`=> signed return: ${JSON.stringify(iyzico.callback(fields))}`)
        response.end("Back from the bank. You can close this tab.")
        void say("complete", iyzico.complete({ paymentId: started.paymentId, orderId, amount: "60.40" })).then(() => say("lookup after", iyzico.lookup(started.paymentId)))
      })
    }).listen(port, "127.0.0.1", () => console.log(`PAGE http://localhost:${port}/ (payment ${started.paymentId})`))
  }
}
