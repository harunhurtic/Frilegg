// Transkriberer opptaket i et intervju lokalt, også etter at det er lastet
// opp — og på nytt, om teksten allerede finnes. Modeller som allerede er
// lastet ned her merkes, og brukes uten ny nedlasting.
import { useEffect, useState } from 'react'
import { Button, Field, Label, Paragraph, Select } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { Dialogvindu } from '../components/Dialogvindu'
import { lastMedieBlob } from '../import/medielagring'
import { listLagredeModeller } from '../transkribering/modell-lager'
import { MODELLSTORRELSER, TRANSKRIBERINGSSPRAK, velgModell, type Modellstorrelse, type Transkriberingssprak } from '../transkribering/modellregister'
import { hentTranskriberingsstandard } from '../transkribering/standardvalg'
import { deltTranskriberingsko } from '../transkribering/ko'
import type { Medie } from '../domain/types'

interface Props {
  prosjektId: string
  sesjonId: string
  /** Navnet som vises i køen (deltakerkoden). */
  navn: string
  medie: Medie
  harTekst: boolean
  onLukk: () => void
}

const SPRAK: Record<Transkriberingssprak, string> = {
  bokmaal: t.transkribering.sprakBokmaal,
  nynorsk: t.transkribering.sprakNynorsk,
  engelsk: t.transkribering.sprakEngelsk,
  automatisk: t.transkribering.sprakAutomatisk,
}
const STORRELSE: Record<Modellstorrelse, string> = {
  tiny: t.transkribering.storrelseTiny,
  base: t.transkribering.storrelseBase,
  small: t.transkribering.storrelseSmall,
  medium: t.transkribering.storrelseMedium,
}

export function TranskriberFraOpptak({ prosjektId, sesjonId, navn, medie, harTekst, onLukk }: Props) {
  const [sprak, setSprak] = useState<Transkriberingssprak>(() => hentTranskriberingsstandard().sprak)
  const [storrelse, setStorrelse] = useState<Modellstorrelse>(() => hentTranskriberingsstandard().storrelse)
  const [nedlastet, setNedlastet] = useState<Set<string>>(new Set())
  const [starter, setStarter] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  useEffect(() => {
    listLagredeModeller().then((l) => setNedlastet(new Set(l.map((m) => m.modellId))))
  }, [])

  const modell = velgModell(sprak, storrelse)
  const erNedlastet = nedlastet.has(modell.modellId)

  // Jobben går i den delte køen og lagrer teksten i intervjuet selv. Dialogen lukkes med en gang;
  // fremdriften vises i tekstområdet (TranskriberingStatus).
  async function start() {
    setStarter(true)
    setFeil(null)
    try {
      const blob = await lastMedieBlob(medie.filsti)
      deltTranskriberingsko.leggTil({ id: crypto.randomUUID(), navn, maal: { prosjektId, sesjonId }, filsti: medie.filsti, fil: blob, varighetSekunder: medie.varighetSekunder, sprak, storrelse })
      onLukk()
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setStarter(false)
    }
  }

  return (
    <Dialogvindu
      tittel={harTekst ? t.editor.transkriberPaNytt : t.editor.transkriberFraOpptak}
      onLukk={onLukk}
      handlinger={
        <>
          <Button type="button" variant="primary" data-color="brand2" disabled={starter} onClick={() => void start()}>
            {harTekst ? t.editor.startPaNytt : t.editor.startTranskribering}
          </Button>
          <Button type="button" variant="secondary" data-color="brand2" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="transkriber-opptak">
        <Paragraph data-size="sm">{t.editor.transkriberHjelp}</Paragraph>
        {harTekst && <Paragraph data-size="sm" className="importkandidat__advarsel">{t.editor.transkriberErstatter}</Paragraph>}
        <div className="innstillinger__felt">
          <Field>
            <Label>{t.transkribering.sprak}</Label>
            <Select value={sprak} disabled={starter} onChange={(e) => setSprak(e.target.value as Transkriberingssprak)}>
              {TRANSKRIBERINGSSPRAK.map((s) => (
                <option key={s} value={s}>{SPRAK[s]}</option>
              ))}
            </Select>
          </Field>
          <Field>
            <Label>{t.transkribering.modellstorrelse}</Label>
            <Select value={storrelse} disabled={starter} onChange={(e) => setStorrelse(e.target.value as Modellstorrelse)}>
              {MODELLSTORRELSER.map((s) => {
                const lastet = nedlastet.has(velgModell(sprak, s).modellId)
                return (
                  <option key={s} value={s}>{STORRELSE[s]}{lastet ? ` – ${t.editor.alleredeNedlastet}` : ''}</option>
                )
              })}
            </Select>
          </Field>
        </div>
        <Paragraph data-size="sm">
          {erNedlastet ? t.editor.modellErNedlastet : t.editor.modellLastesNed(modell.anslattStorrelseMb)}
        </Paragraph>
        {feil && (
          <Paragraph role="alert" data-size="sm" className="importkandidat__advarsel">
            {t.transkribering.feilmelding(feil)}
          </Paragraph>
        )}
      </div>
    </Dialogvindu>
  )
}
