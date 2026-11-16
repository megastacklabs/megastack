/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { Body, Button, Container, Head, Html, Section, Text } from "react-email"

export type LinkEmailProps = {
  brand: string
  heading: string
  body: string
  button: string
  url: string
  ignore: string
}

const ink = "#18181b"
const muted = "#71717a"

/** Email clients ignore most CSS: inline styles only, a table-safe layout, no hidden text. */
export function LinkEmail({ brand, heading, body, button, url, ignore }: LinkEmailProps) {
  return (
    <Html>
      <Head />
      <Body style={{ backgroundColor: "#f4f4f5", fontFamily: "Helvetica, Arial, sans-serif", margin: 0, padding: "24px 0" }}>
        <Container style={{ backgroundColor: "#ffffff", borderRadius: 12, maxWidth: 480, padding: 32 }}>
          <Text style={{ color: muted, fontSize: 13, fontWeight: 700, letterSpacing: 1, margin: "0 0 16px", textTransform: "uppercase" }}>
            {brand}
          </Text>
          <Text style={{ color: ink, fontSize: 22, fontWeight: 700, margin: "0 0 12px" }}>{heading}</Text>
          <Text style={{ color: ink, fontSize: 15, lineHeight: "22px", margin: "0 0 24px" }}>{body}</Text>
          <Section>
            <Button
              href={url}
              style={{ backgroundColor: ink, borderRadius: 8, color: "#ffffff", fontSize: 15, fontWeight: 600, padding: "12px 20px", textDecoration: "none" }}
            >
              {button}
            </Button>
          </Section>
          <Text style={{ color: muted, fontSize: 13, lineHeight: "20px", margin: "24px 0 0" }}>{ignore}</Text>
        </Container>
      </Body>
    </Html>
  )
}
