import test from "node:test"
import assert from "node:assert/strict"
import { cardInfoRequest, cardInput, cardPicture, caretIn, DECLINE_REASONS, declineReason, expiryTyped, fieldMessages, formatCardNumber, payRequest } from "../src"

const good = { holder: "Ayşe Yılmaz", number: "5528790000000008", expiry: "12/30", cvc: "123" }

test("a card typed with spaces or Arabic digits is read, and the result parses again", () => {
  const card = cardInput.parse({ holder: " Ayşe Yılmaz ", number: "٥٥٢٨ ٧٩٠٠ ٠٠٠٠ ٠٠٠٨", expiry: "١٢/٣٠", cvc: "١٢٣" })
  assert.deepEqual(card, good)
  assert.deepEqual(cardInput.parse(card), card)
  // what a browser's autofill or a quick typist gives
  for (const expiry of ["12/2030", "1230", " 12 / 30 "]) assert.equal(cardInput.parse({ ...good, expiry }).expiry, "12/30")
})

test("each wrong part is refused under its own field", () => {
  const why = (more: Partial<typeof good>) => {
    const result = cardInput.safeParse({ ...good, ...more })
    return result.success ? {} : fieldMessages(result.error)
  }
  assert.deepEqual(why({ number: "5528790000000009" }), { number: "CARD_NUMBER_INVALID" }) // one digit off
  assert.deepEqual(why({ number: "1234" }), { number: "CARD_NUMBER_INVALID" })
  assert.deepEqual(why({ expiry: "01/20" }), { expiry: "CARD_EXPIRY_INVALID" }) // past
  assert.deepEqual(why({ expiry: "13/30" }), { expiry: "CARD_EXPIRY_INVALID" })
  assert.deepEqual(why({ cvc: "12" }), { cvc: "CARD_CVC_INVALID" })
  assert.deepEqual(why({ holder: "  " }), { holder: "CARD_NAME_INVALID" })
})

test("a card is good until the end of its month", () => {
  const now = new Date()
  const expiry = `${String(now.getUTCMonth() + 1).padStart(2, "0")}/${String(now.getUTCFullYear() % 100).padStart(2, "0")}`
  assert.equal(cardInput.safeParse({ ...good, expiry }).success, true)
})

test("a card number is shown in the groups printed on the card", () => {
  assert.equal(formatCardNumber("5528790000000008"), "5528 7900 0000 0008")
  assert.equal(formatCardNumber("374427000000003"), "3744 270000 00003") // American Express is 4-6-5
  assert.equal(formatCardNumber("٥٥٢٨ 79-00"), "5528 7900")
  assert.equal(formatCardNumber("12345678901234567890123"), "1234 5678 9012 3456 789") // never longer than a card
})

test("a card lookup takes 6 or 8 digits, nothing longer", () => {
  assert.equal(cardInfoRequest.safeParse({ bin: "540036" }).success, true)
  assert.equal(cardInfoRequest.safeParse({ bin: "54003600" }).success, true)
  // a whole card number must never be accepted here
  for (const bin of ["5400360000000003", "5400360", "54003", "5400360a"]) assert.equal(cardInfoRequest.safeParse({ bin }).success, false)
})

// typing in the middle of a grouped number must not throw the caret to the end
test("the caret stays after the same digit when the number is regrouped", () => {
  assert.equal(caretIn("5528 7900", 0), 0)
  assert.equal(caretIn("5528 7900", 4), 4) // before the space, so backspace there takes a digit next
  assert.equal(caretIn("5528 7900", 5), 6)
  assert.equal(caretIn("5528", 9), 4)
})

test("paying takes a card and nothing else: the amount is always the order's own", () => {
  assert.deepEqual(payRequest.parse({ card: good }), { card: good })
  assert.equal(payRequest.safeParse({}).success, false)
  // an amount sent by the browser is dropped, never read
  assert.deepEqual(payRequest.parse({ card: good, amount: "0.01" }), { card: good })
})

test("a refusal is told in words the person can act on", () => {
  const said = (code: string) => declineReason(code)
  assert.equal(said("10051"), "CARD_NO_FUNDS")
  assert.equal(said("10054"), "CARD_EXPIRED")
  assert.equal(said("10084"), "CARD_CVC_WRONG")
  assert.equal(said("10093"), "CARD_ONLINE_CLOSED")
  for (const code of ["10005", "10012", "10057", "10225"]) assert.equal(said(code), "CARD_ASK_BANK")
  assert.equal(said("3DS"), "BANK_CHECK_FAILED")
  // lost, stolen and fraud stay general on purpose: the person holding the card may not be its owner
  for (const code of ["10041", "10043", "10034", "FRAUD", "", "99999"]) assert.equal(said(code), "PAYMENT_DECLINED")
  for (const code of ["10051", "3DS", "10043"]) assert.ok(DECLINE_REASONS.includes(said(code)))
})

test("the card picture shows what was typed over the places still to fill", () => {
  assert.deepEqual(cardPicture("", ""), { number: "•••• •••• •••• ••••", until: "MM/YY" })
  assert.deepEqual(cardPicture("٥٤٠٠ ٣٦", "1"), { number: "5400 36•• •••• ••••", until: "1/YY" })
  assert.deepEqual(cardPicture("378282", "12/2030"), { number: "3782 82•••• •••••", until: "12/30" })
  assert.equal(expiryTyped("١٢3"), "12/3")
  assert.equal(expiryTyped("12/"), "12")
})
