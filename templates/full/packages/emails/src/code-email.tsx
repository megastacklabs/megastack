/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Body, Container, Head, Html, Section, Text } from "react-email"

export type CodeEmailProps = {
  brand: string
  heading: string
  body: string
  code: string
  expires: string
  ignore: string
}

const ink = "#18181b"
const muted = "#71717a"

/**
 * The 6-digit code email. The code is `dir="ltr"` so bidi reordering can never show a reader a different number
 * (it matters once a translation is right-to-left). No hidden preheader text: spam filters score it badly.
 */
export function CodeEmail({ brand, heading, body, code, expires, ignore }: CodeEmailProps) {
  return (
    <Html>
      <Head />
      <Body style={{ backgroundColor: "#f4f4f5", fontFamily: "Helvetica, Arial, sans-serif", margin: 0, padding: "24px 0" }}>
        <Container style={{ backgroundColor: "#ffffff", borderRadius: 12, maxWidth: 480, padding: 32 }}>
          <Text style={{ color: muted, fontSize: 13, fontWeight: 700, letterSpacing: 1, margin: "0 0 16px", textTransform: "uppercase" }}>
            {brand}
          </Text>
          <Text style={{ color: ink, fontSize: 22, fontWeight: 700, margin: "0 0 12px" }}>{heading}</Text>
          <Text style={{ color: ink, fontSize: 15, lineHeight: "22px", margin: "0 0 20px" }}>{body}</Text>
          <Section style={{ backgroundColor: "#f4f4f5", borderRadius: 10, margin: "0 0 20px", padding: "16px 0" }}>
            <Text dir="ltr" style={{ color: ink, fontSize: 32, fontWeight: 700, letterSpacing: 8, margin: 0, textAlign: "center" }}>
              {code}
            </Text>
          </Section>
          <Text style={{ color: ink, fontSize: 14, lineHeight: "20px", margin: "0 0 8px" }}>{expires}</Text>
          <Text style={{ color: muted, fontSize: 13, lineHeight: "20px", margin: 0 }}>{ignore}</Text>
        </Container>
      </Body>
    </Html>
  )
}
