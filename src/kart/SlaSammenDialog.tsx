// Slå sammen flere temaer, med forhåndsvisning av hvilke koder og
// sitater som følger med, og eventuelle duplikate kodenavn.
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggSlaSammenTemaerKommando, byggReposisjonerTemaKommando, type SlaSammenKilde } from '../core/tema-struktur-kommandoer'
import { hentSitatIderForTema } from '../data/sitat-repo'
import { tellSitaterITemaer } from '../data/tema-repo'
import { finnDuplikateKodenavnVedSammenslaing } from './kart-modell'
import type { Kode, Tema } from '../domain/types'
import { Button, Field, Label, Paragraph, Textarea, Textfield } from '@digdir/designsystemet-react'
import { Dialogvindu } from '../components/Dialogvindu'

interface SlaSammenDialogProps {
  prosjektId: string
  kildeTemaer: Tema[]
  alleTemaer: Tema[]
  alleKoder: Kode[]
  onLukk: () => void
  onFerdig: () => void
}

export function SlaSammenDialog({ prosjektId, kildeTemaer, alleTemaer, alleKoder, onLukk, onFerdig }: SlaSammenDialogProps) {
  const [navn, setNavn] = useState(kildeTemaer.map((t) => t.navn).join(' + '))
  const [beskrivelse, setBeskrivelse] = useState('')
  const [sitatIderPerTema, setSitatIderPerTema] = useState<Map<string, string[]>>(new Map())

  useEffect(() => {
    Promise.all(kildeTemaer.map((tema) => hentSitatIderForTema(tema.id).then((ider) => [tema.id, ider] as const))).then((par) =>
      setSitatIderPerTema(new Map(par)),
    )
  }, [kildeTemaer])

  // Sitatene som følger med: utsagn kodet med kodene i temaene (og undertemaene), og utsagn knyttet til dem for hånd.
  const [totaltAntallSitater, setTotaltAntallSitater] = useState(0)
  useEffect(() => {
    const ider = new Set(kildeTemaer.map((tm) => tm.id))
    for (const u of alleTemaer) if (u.overordnetTemaId && ider.has(u.overordnetTemaId)) ider.add(u.id)
    void tellSitaterITemaer([...ider]).then(setTotaltAntallSitater)
  }, [kildeTemaer, alleTemaer])

  const forhandsvisning = kildeTemaer.map((tema) => ({
    tema,
    koder: alleKoder.filter((k) => k.temaId === tema.id),
    undertemaer: alleTemaer.filter((t) => t.overordnetTemaId === tema.id),
  }))
  const duplikater = finnDuplikateKodenavnVedSammenslaing(forhandsvisning)

  async function bekreft() {
    if (!navn.trim()) return
    const kilder: SlaSammenKilde[] = forhandsvisning.map((f) => ({
      tema: f.tema,
      koder: f.koder,
      undertemaer: f.undertemaer,
      sitatIder: sitatIderPerTema.get(f.tema.id) ?? [],
    }))
    const { kommando, temaId } = byggSlaSammenTemaerKommando(prosjektId, kilder, navn.trim(), beskrivelse)
    const behandler = hentKommandoBehandler()
    await behandler.utfor(kommando)
    // Plasser det sammenslåtte temaet ved kildetemaenes midtpunkt i stedet for midt oppå origo (0, 0).
    const x = kildeTemaer.reduce((sum, t) => sum + t.posisjonX, 0) / kildeTemaer.length
    const y = kildeTemaer.reduce((sum, t) => sum + t.posisjonY, 0) / kildeTemaer.length
    const nyttTema: Tema = { ...kildeTemaer[0], id: temaId, overordnetTemaId: null, navn: navn.trim(), beskrivelse, status: 'under_revisjon' }
    await behandler.utfor(byggReposisjonerTemaKommando(prosjektId, nyttTema, x, y))
    onFerdig()
  }

  return (
    <Dialogvindu
      tittel={t.kart.slaSammenTittel}
      onLukk={onLukk}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={bekreft} disabled={!navn.trim()}>
            {t.kart.slaSammenBekreft}
          </Button>
          <Button type="button" variant="secondary" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="nytttema">
        <ul className="slasammen__forhandsvisning">
          {forhandsvisning.map((f) => (
            <li key={f.tema.id}>
              <strong>{f.tema.navn}</strong>: {t.kart.antallKoder(f.koder.length)}, {t.kart.antallUndertemaer(f.undertemaer.length)}
            </li>
          ))}
        </ul>
        <Paragraph>{t.kart.antallSitaterSomFlyttes(totaltAntallSitater)}</Paragraph>
        {duplikater.length > 0 && (
          <Paragraph className="slasammen__duplikater" role="alert">
            {t.kart.duplikateKoder(duplikater.join(', '))}
          </Paragraph>
        )}
        <Textfield label={t.kart.temaNavn} value={navn} onChange={(e) => setNavn(e.target.value)} autoFocus />
        <Field>
          <Label>{t.kart.temaBeskrivelse}</Label>
          <Textarea rows={3} value={beskrivelse} onChange={(e) => setBeskrivelse(e.target.value)} />
        </Field>
      </div>
    </Dialogvindu>
  )
}
