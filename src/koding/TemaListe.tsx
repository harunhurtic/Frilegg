// «Nytt tema» fra listevisningen: ett enkelt skjema i en dialog — gi temaet
// et navn, og velg (om du vil) hvilke koder som skal inn i det med en gang.
// Selve temaene vises i hierarkiet ved siden av; her er det bare opprettelsen.
import { useEffect, useState } from 'react'
import { Button, Checkbox, Fieldset, Paragraph, Textfield } from '@digdir/designsystemet-react'
import { PlusIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOpprettTemaFraKoderKommando } from '../core/tema-kommandoer'
import { hentKoder } from '../data/kode-repo'
import { Dialogvindu } from '../components/Dialogvindu'
import type { Kode } from '../domain/types'

interface TemaListeProps {
  prosjektId: string
  versjon: number
  onEndret: () => void
}

export function TemaListe({ prosjektId, versjon, onEndret }: TemaListeProps) {
  const [apen, setApen] = useState(false)
  const [koder, setKoder] = useState<Kode[]>([])
  const [navn, setNavn] = useState('')
  const [valgte, setValgte] = useState<Set<string>>(new Set())

  useEffect(() => {
    hentKoder(prosjektId).then(setKoder)
  }, [prosjektId, versjon])

  const ledigeKoder = koder.filter((k) => !k.temaId)

  function lukk() {
    setApen(false)
    setNavn('')
    setValgte(new Set())
  }

  function toggle(id: string) {
    setValgte((forrige) => {
      const ny = new Set(forrige)
      if (ny.has(id)) ny.delete(id)
      else ny.add(id)
      return ny
    })
  }

  async function opprett() {
    if (!navn.trim()) return
    const { kommando } = byggOpprettTemaFraKoderKommando(prosjektId, navn.trim(), koder.filter((k) => valgte.has(k.id)))
    await hentKommandoBehandler().utfor(kommando)
    lukk()
    onEndret()
  }

  return (
    <div className="temaliste">
      <Button type="button" variant="primary" onClick={() => setApen(true)}>
        <PlusIcon aria-hidden="true" />
        {t.koding.nyttTema}
      </Button>

      {apen && (
        <Dialogvindu
          tittel={t.koding.nyttTema}
          onLukk={lukk}
          handlinger={
            <>
              <Button type="button" variant="primary" onClick={() => void opprett()} disabled={!navn.trim()}>
                <PlusIcon aria-hidden="true" />
                {t.koding.opprettTema}
              </Button>
              <Button type="button" variant="secondary" onClick={lukk}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <div className="nytttema">
            <Textfield label={t.koding.temaNavnPlassholder} value={navn} onChange={(e) => setNavn(e.target.value)} autoFocus />
            <Fieldset>
              <Fieldset.Legend>{t.koding.velgKoderForTema}</Fieldset.Legend>
              <Fieldset.Description>{t.koding.velgKoderValgfritt}</Fieldset.Description>
              {ledigeKoder.length === 0 ? (
                <Paragraph data-size="sm">{t.koding.ingenLedigeKoder}</Paragraph>
              ) : (
                <div className="nytttema__koder">
                  {ledigeKoder.map((k) => (
                    <Checkbox key={k.id} label={k.navn} checked={valgte.has(k.id)} onChange={() => toggle(k.id)} />
                  ))}
                </div>
              )}
            </Fieldset>
          </div>
        </Dialogvindu>
      )}
    </div>
  )
}
