// «Metode og dokumentasjon»: teksten om studien som står først i rapporten.
// Den lagres i prosjektet, så den ligger klar neste gang og følger prosjektet ved eksport.
import { useEffect, useState } from 'react'
import { Checkbox, Field, Heading, Label, Paragraph, Textarea } from '@digdir/designsystemet-react'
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
    <section className="rapportvalg__gruppe rapportstudie" aria-label={t.rapport.metode}>
      <Heading level={3} data-size="2xs">
        {t.rapport.metode}
      </Heading>
      <Paragraph data-size="sm">{t.rapport.metodeHjelp}</Paragraph>
      <Field>
        <Label>{t.rapport.metodeFelt}</Label>
        <Textarea rows={5} value={metode} placeholder={t.rapport.metodePlaceholder} onChange={(e) => { setMetode(e.target.value); setLagret(false) }} onBlur={() => void lagre()} />
      </Field>
      <div className="rapportstudie__bunn">
        <Checkbox checked={valg.medMetode} label={t.rapport.medMetode} onChange={() => onValg({ ...valg, medMetode: !valg.medMetode })} />
        {lagret && <span role="status" className="rapportstudie__lagret">{t.rapport.studieLagret}</span>}
      </div>
    </section>
  )
}
