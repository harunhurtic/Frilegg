// «Siste endringer»: alt som er gjort i prosjektet, på tvers av fanene. «Last inn herfra» setter
// prosjektet tilbake til slik det var før en bestemt endring, også langt tilbake i tid og
// også etter at appen har vært lukket. Det kan ikke reverseres.
import { useCallback, useEffect, useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { ArrowUndoIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from './Dialogvindu'
import { BekreftDialog } from './BekreftDialog'
import { hentKommandoBehandler } from '../core/commands'
import { hentEndringer, lastInnHerfra, tellEndringerFra, type EndringsloggRad } from '../data/endringslogg-repo'

/** Hendelsen som åpner dialogen fra andre steder (f.eks. verktøylinjen på lerretet). */
export const APNE_ENDRINGER = 'frilegg:endringer'

const SIDE = 100

interface Props {
  prosjektId: string
  onLukk: () => void
  /** Prosjektet er satt tilbake: alt som vises må lastes på nytt. */
  onLastetInn: () => void
}

export function EndringerDialog({ prosjektId, onLukk, onLastetInn }: Props) {
  const [antall, setAntall] = useState(SIDE)
  const [endringer, setEndringer] = useState<EndringsloggRad[] | null>(null)
  const [kandidat, setKandidat] = useState<{ rad: EndringsloggRad; antall: number } | null>(null)

  const last = useCallback(() => {
    hentEndringer(prosjektId, antall).then(setEndringer)
  }, [prosjektId, antall])

  useEffect(() => {
    last()
    // Angre og gjør om andre steder endrer også listen.
    return hentKommandoBehandler().abonner(last)
  }, [last])

  async function velg(rad: EndringsloggRad) {
    setKandidat({ rad, antall: await tellEndringerFra(prosjektId, rad.id) })
  }

  async function bekreft() {
    if (!kandidat) return
    await lastInnHerfra(prosjektId, kandidat.rad.id)
    hentKommandoBehandler().nullstill()
    setKandidat(null)
    onLastetInn()
    onLukk()
  }

  return (
    <>
      <Dialogvindu tittel={t.endringer.tittel} onLukk={onLukk} stor>
        <div className="endringer">
          <Paragraph data-size="sm">{t.endringer.hjelp}</Paragraph>
          {endringer === null && <Paragraph aria-busy="true">{t.endringer.laster}</Paragraph>}
          {endringer?.length === 0 && <Paragraph>{t.endringer.ingen}</Paragraph>}
          <ol className="endringer__liste">
            {endringer?.map((e) => (
              <li key={e.id} className={e.angret ? 'endringer__rad endringer__rad--angret' : 'endringer__rad'}>
                <span className="endringer__tekst">
                  <span className="endringer__etikett">{e.etikett}</span>
                  <time dateTime={e.tidspunkt}>{new Date(e.tidspunkt).toLocaleString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
                </span>
                {e.angret ? (
                  <span className="endringer__angret">{t.endringer.angret}</span>
                ) : (
                  <Button type="button" variant="tertiary" data-size="sm" aria-label={t.endringer.lastInnHerfraFor(e.etikett)} onClick={() => void velg(e)}>
                    <ArrowUndoIcon aria-hidden="true" />
                    {t.endringer.lastInnHerfra}
                  </Button>
                )}
              </li>
            ))}
          </ol>
          {endringer && endringer.length >= antall && (
            <Button type="button" variant="secondary" onClick={() => setAntall((n) => n + SIDE)}>
              {t.endringer.visFlere}
            </Button>
          )}
        </div>
      </Dialogvindu>
      {kandidat && (
        <BekreftDialog
          tittel={t.endringer.bekreftTittel}
          tekst={t.endringer.bekreftTekst(kandidat.rad.etikett, kandidat.antall)}
          bekreftTekst={t.endringer.bekreftKnapp}
          onBekreft={() => void bekreft()}
          onAvbryt={() => setKandidat(null)}
        />
      )}
    </>
  )
}
