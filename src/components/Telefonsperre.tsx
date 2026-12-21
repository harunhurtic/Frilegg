// Frilegg er laget for PC og nettbrett. På en telefon vises bare denne siden, i stedet for appen (samme type side som når lagringen ikke virker).
import { Heading, Paragraph } from '@digdir/designsystemet-react'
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
  return (
    <main className="lagringsfeil telefonsperre" role="alert">
      <Merkevare />
      <Heading level={1} data-size="md">
        {t.telefonsperre.tittel}
      </Heading>
      <Paragraph>{t.telefonsperre.ingress}</Paragraph>
      <Paragraph>{t.telefonsperre.hvorfor}</Paragraph>
      <Paragraph>{t.telefonsperre.apne}</Paragraph>
    </main>
  )
}
