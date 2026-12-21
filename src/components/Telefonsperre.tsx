// Frilegg er laget for PC og nettbrett. På en telefon vises bare denne siden, i stedet for appen (samme type side som når lagringen ikke virker).
import { useState } from 'react'
import { Button, Heading, Paragraph } from '@digdir/designsystemet-react'
import { CheckmarkIcon, FilesIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Merkevare } from './Merkevare'

/**
 * Telefon: berøringsskjerm der den minste siden av skjermen er under 600 px (det gjelder både stående og liggende telefon),
 * eller en nettleser som oppgir seg som mobil telefon. Nettbrett (minst 600 px på den minste siden) og PC regnes ikke som telefon.
 */
export function erTelefon(): boolean {
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent
  if (/iPhone|iPod|Android.+Mobile|Windows Phone/i.test(ua)) return true
  const minste = Math.min(window.screen.width, window.screen.height)
  return window.matchMedia('(pointer: coarse)').matches && minste > 0 && minste < 600
}

export function Telefonsperre() {
  const [kopiert, setKopiert] = useState(false)
  async function kopier() {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname)
      setKopiert(true)
    } catch {
      /* utklippstavlen er ikke tilgjengelig: adressen står i teksten */
    }
  }
  return (
    <main className="lagringsfeil telefonsperre" role="alert">
      <Merkevare />
      <Heading level={1} data-size="md">
        {t.telefonsperre.tittel}
      </Heading>
      <Paragraph>{t.telefonsperre.ingress}</Paragraph>
      <Paragraph>{t.telefonsperre.hvorfor}</Paragraph>
      <Heading level={2} data-size="xs">
        {t.telefonsperre.apneTittel}
      </Heading>
      <ul>
        {t.telefonsperre.apne.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <div>
        <Button type="button" variant="primary" onClick={() => void kopier()}>
          {kopiert ? <CheckmarkIcon aria-hidden="true" /> : <FilesIcon aria-hidden="true" />}
          {kopiert ? t.telefonsperre.kopiert : t.telefonsperre.kopier}
        </Button>
      </div>
    </main>
  )
}
