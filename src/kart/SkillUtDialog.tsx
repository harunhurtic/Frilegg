// Splitte et tema ved å skille ut valgte koder/undertemaer som et nytt tema.
import { useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggSkillUtTemaKommando, byggReposisjonerTemaKommando } from '../core/tema-struktur-kommandoer'
import type { Kode, Tema } from '../domain/types'
import { Button, Checkbox, Field, Fieldset, Label, Textarea, Textfield } from '@digdir/designsystemet-react'
import { Dialogvindu } from '../components/Dialogvindu'

interface SkillUtDialogProps {
  prosjektId: string
  kildeTema: Tema
  alleTemaer: Tema[]
  alleKoder: Kode[]
  onLukk: () => void
  onFerdig: () => void
}

export function SkillUtDialog({ prosjektId, kildeTema, alleTemaer, alleKoder, onLukk, onFerdig }: SkillUtDialogProps) {
  const koderITema = alleKoder.filter((k) => k.temaId === kildeTema.id)
  const undertemaerITema = alleTemaer.filter((t) => t.overordnetTemaId === kildeTema.id)
  const [navn, setNavn] = useState('')
  const [beskrivelse, setBeskrivelse] = useState('')
  const [valgteKoder, setValgteKoder] = useState<Set<string>>(new Set())
  const [valgteUndertemaer, setValgteUndertemaer] = useState<Set<string>>(new Set())

  function toggle(sett: Set<string>, setSett: (s: Set<string>) => void, id: string) {
    const ny = new Set(sett)
    if (ny.has(id)) ny.delete(id)
    else ny.add(id)
    setSett(ny)
  }

  const antallValgt = valgteKoder.size + valgteUndertemaer.size

  async function bekreft() {
    if (!navn.trim() || antallValgt === 0) return
    const { kommando, temaId } = byggSkillUtTemaKommando(
      prosjektId,
      kildeTema,
      navn.trim(),
      beskrivelse,
      koderITema.filter((k) => valgteKoder.has(k.id)),
      undertemaerITema.filter((t) => valgteUndertemaer.has(t.id)),
    )
    const behandler = hentKommandoBehandler()
    await behandler.utfor(kommando)
    // Plasser det utskilte temaet synlig ved siden av kildetemaet i stedet for midt oppå det (0, 0).
    const nyttTema: Tema = { ...kildeTema, id: temaId, overordnetTemaId: null, navn: navn.trim(), beskrivelse, status: 'under_revisjon' }
    await behandler.utfor(byggReposisjonerTemaKommando(prosjektId, nyttTema, kildeTema.posisjonX + 260, kildeTema.posisjonY + 140))
    onFerdig()
  }

  return (
    <Dialogvindu
      tittel={t.kart.skillUtTittel(kildeTema.navn)}
      onLukk={onLukk}
      handlinger={
        <>
          <Button type="button" variant="primary" onClick={bekreft} disabled={!navn.trim() || antallValgt === 0}>
            {t.kart.skillUtBekreft}
          </Button>
          <Button type="button" variant="secondary" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="nytttema">
        {koderITema.length > 0 && (
          <Fieldset>
            <Fieldset.Legend>{t.kart.velgKoderASkilleUt}</Fieldset.Legend>
            {koderITema.map((k) => (
              <Checkbox key={k.id} label={k.navn} checked={valgteKoder.has(k.id)} onChange={() => toggle(valgteKoder, setValgteKoder, k.id)} />
            ))}
          </Fieldset>
        )}

        {undertemaerITema.length > 0 && (
          <Fieldset>
            <Fieldset.Legend>{t.kart.velgUndertemaerASkilleUt}</Fieldset.Legend>
            {undertemaerITema.map((ut) => (
              <Checkbox key={ut.id} label={ut.navn} checked={valgteUndertemaer.has(ut.id)} onChange={() => toggle(valgteUndertemaer, setValgteUndertemaer, ut.id)} />
            ))}
          </Fieldset>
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
