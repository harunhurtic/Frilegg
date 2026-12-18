// Veiledning for å installere Frilegg som app i nettlesere som ikke lar siden selv vise en installeringsdialog (Safari, Firefox, og Chrome-lignende
// nettlesere der tilbudet ikke er kommet). Viser trinnene for nettleseren og enheten man bruker.
import type { ReactNode } from 'react'
import { Button, Heading, Paragraph } from '@digdir/designsystemet-react'
import { MenuElipsisVerticalIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from './Dialogvindu'
import type { Nettleser, Plattform } from './useInstallerApp'

/** Del-symbolet i Safari på iPhone og iPad: en firkant med en pil som peker opp. */
function DelIkon() {
  return (
    <svg className="installer__ikon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 15V3M8 7l4-4 4 4" />
      <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
    </svg>
  )
}

/** Gjør **tekst** til fet skrift, og erstatter {del} og {meny} med symbolene. */
function formater(tekst: string): ReactNode[] {
  return tekst.split(/(\*\*[^*]+\*\*|\{del\}|\{meny\})/).map((del, i) => {
    if (del === '{del}') return <DelIkon key={i} />
    if (del === '{meny}') return <MenuElipsisVerticalIcon key={i} className="installer__ikon" aria-hidden="true" />
    if (del.startsWith('**')) return <strong key={i}>{del.slice(2, -2)}</strong>
    return del
  })
}

type Veiledning = { overskrift: string; steg: readonly string[]; merknad: string }

export function veiledningFor(nettleser: Nettleser, plattform: Plattform): Veiledning {
  if (plattform === 'ios') return t.installer.ios
  if (nettleser === 'safari') return t.installer.safariMac
  if (nettleser === 'firefox') return t.installer.firefoxAndroid
  return plattform === 'android' ? t.installer.chromeAndroid : t.installer.nettleserSomStotter
}

export function InstallerDialog({ nettleser, plattform, onLukk }: { nettleser: Nettleser; plattform: Plattform; onLukk: () => void }) {
  const v = veiledningFor(nettleser, plattform)
  return (
    <Dialogvindu
      liten
      tittel={t.installer.tittel}
      onLukk={onLukk}
      handlinger={
        <Button type="button" variant="primary" onClick={onLukk}>
          {t.installer.ferdig}
        </Button>
      }
    >
      <div className="installer">
        <Paragraph>{t.installer.ingress}</Paragraph>
        <Heading level={3} data-size="2xs">
          {v.overskrift}
        </Heading>
        {v.steg.length > 0 && (
          <ol className="installer__steg" aria-label={t.installer.stegTittel}>
            {v.steg.map((s) => (
              <li key={s}>
                <span>{formater(s)}</span>
              </li>
            ))}
          </ol>
        )}
        {v.merknad && (
          <Paragraph data-size="sm" className="installer__merknad">
            {v.merknad}
          </Paragraph>
        )}
      </div>
    </Dialogvindu>
  )
}
