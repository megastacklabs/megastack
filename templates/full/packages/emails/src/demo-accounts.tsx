/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Body, Button, Container, Head, Html, Section, Text, render } from "react-email"

type Copy = {
  dir: "ltr" | "rtl"
  subject: string
  intro: string
  roles: Record<string, string>
  email: string
  password: string
  button: string
  note: (minutes: number) => string
}

const en: Copy = {
  dir: "ltr",
  subject: "Your demo sign-in",
  intro: "Use this to try the demo.",
  roles: { user: "User", admin: "Admin" },
  email: "Email",
  password: "Password",
  button: "Sign in",
  note: (minutes) => `It works for ${minutes} minutes. If you did not ask for this, ignore this email.`,
}

const COPY: Record<string, Copy> = {
  en,
  // @feature i18n
  ar: {
    dir: "rtl",
    subject: "بيانات دخولك التجريبية",
    intro: "استخدمها لتجربة الموقع.",
    roles: { user: "مستخدم", admin: "مدير" },
    email: "البريد",
    password: "كلمة المرور",
    button: "تسجيل الدخول",
    note: (minutes) => `تعمل لمدة ${minutes} دقيقة. إن لم تكن أنت من طلبها فتجاهل هذه الرسالة.`,
  },
  tr: {
    dir: "ltr",
    subject: "Demo giriş bilgileriniz",
    intro: "Demoyu denemek için bunu kullanın.",
    roles: { user: "Kullanıcı", admin: "Yönetici" },
    email: "E-posta",
    password: "Şifre",
    button: "Giriş yap",
    note: (minutes) => `${minutes} dakika boyunca çalışır. Bunu siz istemediyseniz bu e-postayı yok sayın.`,
  },
  // @end
}

export type DemoAccountsInput = {
  locale: string
  accounts: { role: string; email: string; password: string }[]
  url: string
  minutes: number
  brand?: string
}

const ink = "#18181b"
const muted = "#71717a"
const line = { color: ink, fontSize: 14, lineHeight: "22px", margin: 0 }
/** An address and a password always read left to right, in an Arabic email too. */
const code = { fontFamily: "Courier New, monospace" }

/** The sign-ins a demo visitor asked for. Inline styles only, like the other emails. Returns HTML + the text twin. */
export async function renderDemoAccounts({ locale, accounts, url, minutes, brand = "Megastack" }: DemoAccountsInput) {
  const copy = COPY[locale] ?? en
  const listed = accounts.map((account) => ({ ...account, label: copy.roles[account.role] ?? account.role }))
  const note = copy.note(minutes)
  const html = await render(
    <Html lang={locale} dir={copy.dir}>
      <Head />
      <Body style={{ backgroundColor: "#f4f4f5", fontFamily: "Helvetica, Arial, sans-serif", margin: 0, padding: "24px 0" }}>
        <Container dir={copy.dir} style={{ backgroundColor: "#ffffff", borderRadius: 12, maxWidth: 480, padding: 32 }}>
          <Text style={{ color: muted, fontSize: 13, fontWeight: 700, letterSpacing: 1, margin: "0 0 16px", textTransform: "uppercase" }}>{brand}</Text>
          <Text style={{ color: ink, fontSize: 22, fontWeight: 700, margin: "0 0 12px" }}>{copy.subject}</Text>
          <Text style={{ color: ink, fontSize: 15, lineHeight: "22px", margin: "0 0 20px" }}>{copy.intro}</Text>
          {listed.map((account) => (
            <Section key={account.email} style={{ backgroundColor: "#f4f4f5", borderRadius: 8, margin: "0 0 12px", padding: "12px 16px" }}>
              <Text style={{ ...line, fontWeight: 700 }}>{account.label}</Text>
              <Text style={line}>
                {copy.email}: <span dir="ltr" style={code}>{account.email}</span>
              </Text>
              <Text style={line}>
                {copy.password}: <span dir="ltr" style={code}>{account.password}</span>
              </Text>
            </Section>
          ))}
          <Section style={{ marginTop: 12 }}>
            <Button href={url} style={{ backgroundColor: ink, borderRadius: 8, color: "#ffffff", fontSize: 15, fontWeight: 600, padding: "12px 20px", textDecoration: "none" }}>
              {copy.button}
            </Button>
          </Section>
          <Text style={{ color: muted, fontSize: 13, lineHeight: "20px", margin: "24px 0 0" }}>{note}</Text>
        </Container>
      </Body>
    </Html>
  )
  const blocks = listed.map((account) => `${account.label}\n${copy.email}: ${account.email}\n${copy.password}: ${account.password}`)
  const text = [copy.subject, copy.intro, ...blocks, `${copy.button}: ${url}`, note].join("\n\n")
  return { subject: copy.subject, html, text }
}
