// Vises i stedet for appen når databasen ikke kan åpnes (for eksempel fordi nettleseren ikke gir tilgang til lagringen).
import { Button, Details, Heading, Paragraph } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { Merkevare } from './Merkevare'

export function Lagringsfeil({ melding, arsak }: { melding: string; /** Årsaken i klartekst, når den er kjent (vises før de tekniske detaljene). */ arsak?: string }) {
  return (
    <main className="lagringsfeil" role="alert">
      <Merkevare />
      <Heading level={1} data-size="md">
        {t.lagring.feilTittel}
      </Heading>
      {arsak && (
        <Paragraph>
          <strong>{arsak}</strong>
        </Paragraph>
      )}
      <Paragraph>{t.lagring.feilIngress}</Paragraph>
      <Heading level={2} data-size="xs">
        {t.lagring.feilArsakerTittel}
      </Heading>
      <ul>
        {t.lagring.feilArsaker.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <div>
        <Button type="button" variant="primary" onClick={() => window.location.reload()}>
          {t.lagring.feilProvIgjen}
        </Button>
      </div>
      {melding && (
        <Details>
          <Details.Summary>{t.lagring.feilDetaljer}</Details.Summary>
          <Details.Content>
            <pre>{melding}</pre>
          </Details.Content>
        </Details>
      )}
    </main>
  )
}
