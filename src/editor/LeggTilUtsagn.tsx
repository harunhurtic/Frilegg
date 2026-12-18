// Legg til et utsagn i teksten for hånd — for eksempel en del som mangler i
// transkripsjonen. Velg hvem som snakker, skriv teksten, og velg hvor i
// samtalen det skal stå.
import { useState } from 'react'
import { Button, Field, Label, Paragraph, Select, Textarea, Textfield, ToggleGroup } from '@digdir/designsystemet-react'
import { ClockIcon, PlusIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from '../components/Dialogvindu'
import { hentKommandoBehandler } from '../core/commands'
import { byggLeggTilYtringKommando } from '../core/ytring-kommandoer'
import type { Ytring } from '../domain/types'
import { plasserUtsagn } from './ytring-operasjoner'

interface Props {
  prosjektId: string
  transkripsjonId: string
  ytringer: Ytring[]
  /** Finnes det et opptak (video eller lyd), knyttes utsagnet til tidspunktet der man er i opptaket. */
  medTid: boolean
  /** «video» eller «lyd»: brukes i teksten på knappen. */
  medieType?: 'video' | 'lyd'
  /** Der opptaket sto da dialogen ble åpnet (sekunder). */
  startTid: number
  /** Lengden på opptaket, for å holde tidspunktet innenfor. */
  varighet: number
  onLukk: () => void
  onFerdig: (nyYtringId: string) => void
}

function formaterTid(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

/** «1:23», «1:23,5» eller «83» → sekunder, eller null om det ikke er et tidspunkt. */
export function tolkTid(tekst: string): number | null {
  const t = tekst.trim().replace(',', '.')
  const treff = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(t)
  if (!treff) return null
  return (treff[1] ? Number(treff[1]) * 60 : 0) + Number(treff[2])
}

const ANNEN = '__annen__'

export function LeggTilUtsagn({ prosjektId, transkripsjonId, ytringer, medTid, medieType, startTid, varighet, onLukk, onFerdig }: Props) {
  const talere = [...new Set(ytringer.map((y) => y.taler))]
  const [taler, setTaler] = useState(talere[0] ?? ANNEN)
  const [nyTaler, setNyTaler] = useState('')
  const [tekst, setTekst] = useState('')
  const startTekst = formaterTid(startTid)
  const [tidTekst, setTidTekst] = useState(startTekst)
  const [etter, setEtter] = useState(ytringer.length - 1)
  // Enten et tidspunkt i opptaket, eller «etter» et annet utsagn – aldri begge på en gang.
  const [modus, setModus] = useState<'tid' | 'etter'>(medTid ? 'tid' : 'etter')
  const brukTid = medTid && modus === 'tid'

  const talerNavn = taler === ANNEN ? nyTaler.trim() : taler
  const tolketTid = brukTid ? tolkTid(tidTekst) : null
  const gyldigTid = !brukTid || (tolketTid !== null && (varighet <= 0 || tolketTid <= varighet + 0.5))
  const kanLagre = tekst.trim().length > 0 && talerNavn.length > 0 && gyldigTid

  // Hvor utsagnet havner: mellom utsagnene som starter før og etter det valgte tidspunktet.
  const sortert = [...ytringer].sort((a, b) => a.startSekund - b.startSekund)
  const forrige = tolketTid !== null ? [...sortert].reverse().find((y) => y.startSekund <= tolketTid) : undefined
  const neste = tolketTid !== null ? sortert.find((y) => y.startSekund > tolketTid) : undefined
  const sammeTid = tolketTid !== null ? sortert.filter((y) => y.startSekund <= tolketTid && y.sluttSekund > tolketTid) : []
  async function lagre() {
    let start: number
    let slutt: number
    if (brukTid && tolketTid !== null) {
      // Anslått varighet ut fra antall ord, men ikke forbi neste utsagn.
      const ord = tekst.trim().split(/\s+/).length
      start = Math.round(tolketTid * 10) / 10
      slutt = start + Math.max(1.5, ord * 0.4)
      if (neste) slutt = Math.max(start + 0.5, Math.min(slutt, neste.startSekund))
    } else {
      ;({ start, slutt } = plasserUtsagn(medTid ? sortert : ytringer, etter))
    }
    // Står utsagnet ved siden av utsagn uten tidspunkt (tekst uten tidskoder), får det heller ikke et tidspunkt før man setter det.
    const liste = medTid ? sortert : ytringer
    const naboer = [liste[etter], liste[etter + 1]].filter((y): y is Ytring => Boolean(y))
    const tidSatt = (brukTid && tolketTid !== null) || (naboer.length > 0 ? naboer.every((y) => y.tidSatt) : medTid)
    const { kommando, ytringId } = byggLeggTilYtringKommando(prosjektId, transkripsjonId, { taler: talerNavn, tekst: tekst.trim(), start, slutt, tidSatt })
    await hentKommandoBehandler().utfor(kommando)
    onFerdig(ytringId)
  }

  const kort = (y: Ytring) => `${formaterTid(y.startSekund)} ${y.taler}: ${y.tekst.slice(0, 40)}${y.tekst.length > 40 ? '…' : ''}`

  return (
    <Dialogvindu
      tittel={t.editor.leggTilUtsagnTittel}
      onLukk={onLukk}
      handlinger={
        <>
          <Button type="button" variant="primary" disabled={!kanLagre} onClick={() => void lagre()}>
            <PlusIcon aria-hidden="true" />
            {t.editor.leggTilUtsagnKnapp}
          </Button>
          <Button type="button" variant="secondary" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="nytttema">
        {medTid && ytringer.length > 0 && (
          <div className="leggtilutsagn__modus">
            <Paragraph data-size="sm" className="leggtilutsagn__modustittel">{t.editor.hvorSkalDetStaa}</Paragraph>
            <ToggleGroup value={modus} onChange={(v) => setModus(v as 'tid' | 'etter')} aria-label={t.editor.hvorSkalDetStaa} data-size="sm">
              <ToggleGroup.Item value="tid">{t.editor.modusTid}</ToggleGroup.Item>
              <ToggleGroup.Item value="etter">{t.editor.modusEtter}</ToggleGroup.Item>
            </ToggleGroup>
          </div>
        )}
        {brukTid && (
          <div className="leggtilutsagn__tid">
            <Textfield
              label={t.editor.tidspunktIOpptaket}
              description={t.editor.tidspunktHjelp}
              value={tidTekst}
              onChange={(e) => setTidTekst(e.target.value)}
              error={gyldigTid ? undefined : t.editor.ugyldigTidspunkt(formaterTid(varighet))}
              inputMode="decimal"
            />
            {tidTekst.trim() !== startTekst && (
              <Button type="button" variant="tertiary" data-size="sm" onClick={() => setTidTekst(startTekst)}>
                <ClockIcon aria-hidden="true" />
                {t.editor.brukTidNaa(startTekst, medieType === 'lyd' ? t.editor.iLyden : t.editor.iVideoen)}
              </Button>
            )}
            {gyldigTid && (
              <Paragraph data-size="sm" className="leggtilutsagn__plass" role="status">
                {forrige || neste ? (
                  <>
                    {forrige && <>{t.editor.kommerEtter(kort(forrige))} </>}
                    {neste && <>{t.editor.kommerFor(kort(neste))}</>}
                  </>
                ) : (
                  t.editor.forsteUtsagn
                )}
                {sammeTid.length > 0 && <> {t.editor.leggesTilSammen}</>}
              </Paragraph>
            )}
          </div>
        )}
        {!brukTid && ytringer.length > 0 && (
          <Field>
            <Label>{t.editor.etterHvilketUtsagn}</Label>
            <Select value={etter} onChange={(e) => setEtter(Number(e.target.value))}>
              <option value={-1}>{t.editor.forst}</option>
              {(medTid ? sortert : ytringer).map((y, i) => (
                <option key={y.id} value={i}>
                  {t.editor.etterUtsagn(`${medTid ? `${formaterTid(y.startSekund)} ` : ''}${y.taler}: ${y.tekst.slice(0, 40)}${y.tekst.length > 40 ? '…' : ''}`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field>
          <Label>{t.editor.hvemSnakker}</Label>
          <Select value={taler} onChange={(e) => setTaler(e.target.value)}>
            {talere.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
            <option value={ANNEN}>{t.editor.annenTaler}</option>
          </Select>
        </Field>
        {taler === ANNEN && <Textfield label={t.editor.nyttTalernavn} value={nyTaler} onChange={(e) => setNyTaler(e.target.value)} autoFocus />}
        <Field>
          <Label>{t.editor.utsagnTekst}</Label>
          <Textarea rows={4} value={tekst} onChange={(e) => setTekst(e.target.value)} autoFocus={taler !== ANNEN} />
        </Field>
      </div>
    </Dialogvindu>
  )
}
