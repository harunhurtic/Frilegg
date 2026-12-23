// «Metode og dokumentasjon»: teksten om studien som står først i rapporten.
// Den lagres i prosjektet, så den ligger klar neste gang og følger prosjektet ved eksport.
import { useEffect, useState } from 'react'
import { Checkbox, Fieldset, Textarea } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOppdaterStudietekstKommando } from '../core/prosjekt-kommandoer'
import { hentProsjekt } from '../data/prosjekt-repo'
import type { Prosjekt } from '../domain/types'
import type { Rapportvalg } from '../eksport/rapport-bygger'

interface Props {
  prosjektId: string
  valg: Rapportvalg
  onValg: (valg: Rapportvalg) => void
  /** Kalles etter lagring, så forhåndsvisningen leses på nytt. */
  onLagret: () => void
}

export function RapportStudietekst({ prosjektId, valg, onValg, onLagret }: Props) {
  const [prosjekt, setProsjekt] = useState<Prosjekt | null>(null)
  const [metode, setMetode] = useState('')
  const [lagret, setLagret] = useState(false)

  useEffect(() => {
    void hentProsjekt(prosjektId).then((p) => {
      if (!p) return
      setProsjekt(p)
      setMetode(p.metode)
    })
  }, [prosjektId])

  async function lagre() {
    if (!prosjekt || metode === prosjekt.metode) return
    await hentKommandoBehandler().utfor(byggOppdaterStudietekstKommando(prosjekt, { forskningssporsmal: prosjekt.forskningssporsmal, metode: metode.trim() }))
    const oppdatert = await hentProsjekt(prosjektId)
    if (oppdatert) setProsjekt(oppdatert)
    setLagret(true)
    onLagret()
  }

  return (
    <Fieldset className="rapportvalg__gruppe rapportstudie">
      {/* Tittelen står bare her. «Skriv selv»: teksten man skriver erstatter den automatiske metodeteksten i rapporten. */}
      <Fieldset.Legend>{t.rapport.metode}</Fieldset.Legend>
      <Checkbox checked={valg.medMetode} label={t.rapport.skrivSelv} onChange={() => onValg({ ...valg, medMetode: !valg.medMetode })} />
      {valg.medMetode && (
        <>
          <Textarea
            rows={5}
            aria-label={t.rapport.metodeFelt}
            value={metode}
            placeholder={t.rapport.metodePlaceholder}
            onChange={(e) => {
              setMetode(e.target.value)
              setLagret(false)
            }}
            onBlur={() => void lagre()}
          />
          <div className="rapportstudie__bunn">{lagret && <span role="status" className="rapportstudie__lagret">{t.rapport.studieLagret}</span>}</div>
        </>
      )}
    </Fieldset>
  )
}
