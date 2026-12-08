import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props { name?: string; quizTitle?: string; downloadUrl?: string; expiresDays?: number }
const CertificateEmail = ({ name, quizTitle, downloadUrl, expiresDays = 7 }: Props) => (
  <Html lang="en" dir="ltr"><Head /><Preview>Your Amehnities certificate for {quizTitle || 'your assessment'} is ready</Preview>
    <Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#16324f' }}>
      <Container style={{ maxWidth: '560px', padding: '32px 24px' }}>
        <Text style={{ color: '#087f8c', fontWeight: 700, letterSpacing: '2px' }}>AMEHNITIES</Text>
        <Section style={{ borderTop: '4px solid #087f8c', paddingTop: '20px' }}>
          <Heading style={{ fontSize: '28px', lineHeight: '36px' }}>Your achievement, recognised.</Heading>
          <Text>Hello {name || 'participant'},</Text>
          <Text>Congratulations! You have met the required pass mark for <strong>{quizTitle || 'your assessment'}</strong>. Your personalised certificate is ready.</Text>
          {downloadUrl && <Button href={downloadUrl} style={{ backgroundColor: '#087f8c', color: '#ffffff', padding: '14px 24px', borderRadius: '6px', fontWeight: 700 }}>Download your certificate</Button>}
          <Text style={{ fontSize: '13px', color: '#526577' }}>This private link expires in {expiresDays} days. Keep it private. If it has expired, ask your training administrator for a fresh certificate link.</Text>
          <Text style={{ fontSize: '13px', color: '#526577' }}>This address is used only to send your quiz certificate. You do not need an Amehnities account.</Text>
        </Section>
      </Container>
    </Body>
  </Html>
)
export const template = { component: CertificateEmail, subject: (data: Record<string, any>) => `Your Amehnities certificate — ${data.quizTitle || 'Assessment'}`, displayName: 'Quiz certificate', previewData: { name: 'Amina Yusuf', quizTitle: 'Training post-test', downloadUrl: 'https://amehnities.org', expiresDays: 7 } } satisfies TemplateEntry