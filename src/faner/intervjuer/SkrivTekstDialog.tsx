// Opprett et intervju ved å skrive utsagn ett for ett, eller lime inn en hel
// samtale og la appen dele den opp. Hvert utsagn har en tydelig taler
// (moderator eller deltaker), og moderatoren vises i intervjuet etterpå.
import { useState } from 'react'
import { useOnboardingTilstand } from '../../onboarding/styring'
import { Button, Field, Label, Paragraph, Select, Textarea, Textfield, Tooltip } from '@digdir/designsystemet-react'
import { PlusIcon, TrashIcon, FileTextIcon } from '@navikt/aksel-icons'
import { t } from '../../i18n'
import { hentKommandoBehandler } from '../../core/commands'
import { byggImporterSesjonKommando } from '../../core/sesjon-kommandoer'
import { tolkTekst } from '../../import/tolk-tekst'
import type { TolketTranskripsjon } from '../../import/typer'
import { Dialogvindu } from '../../components/Dialogvindu'

interface Props {
  prosjektId: string
  foreslattKode: string
  onLukk: () => void
  onFerdig: (sesjonId: string) => void
}

interface Rad {
  id: number
  taler: string
  tekst: string
}

let nesteRadId = 1

export function SkrivTekstDialog({ prosjektId, foreslattKode, onLukk, onFerdig }: Props) {
  const [kode, setKode] = useState(foreslattKode)
  const [dato, setDato] = useState(() => new Date().toISOString().slice(0, 10))
  const [moderator, setModerator] = useState('')
  // Under gjennomgangen vises dialogen med et utfylt eksempel (ingenting lagres).
  const eksempel = useOnboardingTilstand().demo !== null
  const [rader, setRader] = useState<Rad[]>(() =>
    eksempel
      ? [
          { id: nesteRadId++, taler: 'moderator', tekst: 'Hvordan opplevde du første møte med tjenesten?' },
          { id: nesteRadId++, taler: 'deltaker', tekst: 'Det var enkelt å komme i gang, men jeg savnet en kort veiledning.' },
        ]
      : [{ id: nesteRadId++, taler: 'moderator', tekst: '' }],
  )
  const [limInn, setLimInn] = useState('')
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const moderatorNavn = moderator.trim() || t.intervjuer.moderatorStandard
  const deltakerNavn = kode.trim() || foreslattKode
  const talerAlternativer = [...new Set([moderatorNavn, deltakerNavn, ...rader.map((r) => r.taler).filter((x) => x && x !== 'moderator' && x !== 'deltaker')])]

  /** «moderator»/«deltaker» er plassholdere som følger med når navnene endres. */
  function talerNavn(taler: string): string {
    return taler === 'moderator' ? moderatorNavn : taler === 'deltaker' ? deltakerNavn : taler
  }

  const fyllteRader = rader.filter((r) => r.tekst.trim())

  function oppdater(id: number, felter: Partial<Rad>) {
    setRader((forrige) => forrige.map((r) => (r.id === id ? { ...r, ...felter } : r)))
  }

  function leggTilRad() {
    setRader((forrige) => {
      const sist = forrige[forrige.length - 1]
      const neste = sist?.taler === 'moderator' ? 'deltaker' : 'moderator'
      return [...forrige, { id: nesteRadId++, taler: neste, tekst: '' }]
    })
  }

  function fjern(id: number) {
    setRader((forrige) => (forrige.length > 1 ? forrige.filter((r) => r.id !== id) : [{ ...forrige[0], tekst: '' }]))
  }

  function delOppInnlimt() {
    const tolket = tolkTekst(limInn)
    if (tolket.ytringer.length === 0) return
    let forrigeErModerator = rader[rader.length - 1]?.taler !== 'moderator'
    const nye: Rad[] = tolket.ytringer.map((y) => {
      let taler: string
      if (y.taler) {
        const lav = y.taler.toLowerCase()
        const erModerator = [moderatorNavn.toLowerCase(), 'moderator', 'intervjuer'].includes(lav)
        const erDeltaker = [deltakerNavn.toLowerCase(), 'deltaker'].includes(lav)
        taler = erModerator ? 'moderator' : erDeltaker ? 'deltaker' : y.taler
      } else {
        taler = forrigeErModerator ? 'moderator' : 'deltaker'
      }
      forrigeErModerator = taler === 'moderator'
      return { id: nesteRadId++, taler, tekst: y.tekst }
    })
    setRader((forrige) => [...forrige.filter((r) => r.tekst.trim()), ...nye])
    setLimInn('')
  }

  async function opprett() {
    setJobber(true)
    setFeil(null)
    try {
      const ytringer = fyllteRader.map((r, i) => ({ taler: talerNavn(r.taler), start: i, slutt: i + 1, tekst: r.tekst.trim(), ord: null }))
      const transkripsjon: TolketTranskripsjon = {
        talere: [...new Set(ytringer.map((y) => y.taler))],
        ytringer,
        advarsler: ['Teksten har ingen tidskoder. Utsagnene står i den rekkefølgen de ble skrevet.'],
        harTidskoder: false,
      }
      const { kommando, sesjonId } = await byggImporterSesjonKommando({
        prosjektId,
        deltakerKode: deltakerNavn,
        dato,
        moderator: moderator.trim(),
        guide: '',
        medie: null,
        transkripsjon,
        kilde: 'skrevet',
      })
      await hentKommandoBehandler().utfor(kommando)
      onFerdig(sesjonId)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setJobber(false)
    }
  }

  return (
    <Dialogvindu
      tittel={t.intervjuer.skrivTekstTittel}
      onLukk={onLukk}
      stor
      handlinger={
        <>
          <Button type="button" variant="primary" disabled={fyllteRader.length === 0 || jobber} onClick={() => void opprett()}>
            <PlusIcon aria-hidden="true" />
            {t.intervjuer.opprettIntervju}
          </Button>
          <Button type="button" variant="secondary" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <div className="skrivtekst">
        <Paragraph data-size="sm">{t.intervjuer.skrivTekstHjelp}</Paragraph>
        <div className="skrivtekst__felt">
          <Textfield label={t.importer.deltakerkode} value={kode} onChange={(e) => setKode(e.target.value)} />
          <Textfield label={t.importer.moderator} placeholder={t.intervjuer.moderatorHjelp} value={moderator} onChange={(e) => setModerator(e.target.value)} />
          <Textfield label={t.importer.dato} type="date" value={dato} onChange={(e) => setDato(e.target.value)} />
        </div>

        <ol className="skrivtekst__rader" aria-label={t.intervjuer.utsagnListe}>
          {rader.map((rad, i) => (
            <li key={rad.id} className="skrivtekst__rad">
              <Field className="skrivtekst__taler">
                <Label>{t.intervjuer.talerFor(i + 1)}</Label>
                <Select value={rad.taler} onChange={(e) => oppdater(rad.id, { taler: e.target.value })}>
                  <option value="moderator">{moderator.trim() ? `${moderatorNavn} (${t.intervjuer.moderatorRolle})` : t.intervjuer.moderatorStandard}</option>
                  <option value="deltaker">{deltakerNavn} ({t.intervjuer.deltakerRolle})</option>
                  {talerAlternativer
                    .filter((n) => n !== moderatorNavn && n !== deltakerNavn)
                    .map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field className="skrivtekst__tekstfelt">
                <Label>{t.intervjuer.utsagnFor(i + 1)}</Label>
                <Textarea rows={2} value={rad.tekst} onChange={(e) => oppdater(rad.id, { tekst: e.target.value })} />
              </Field>
              <Tooltip content={t.intervjuer.fjernUtsagn(i + 1)}>
                <Button type="button" icon variant="tertiary" data-color="danger" aria-label={t.intervjuer.fjernUtsagn(i + 1)} onClick={() => fjern(rad.id)}>
                  <TrashIcon aria-hidden="true" />
                </Button>
              </Tooltip>
            </li>
          ))}
        </ol>

        <div>
          <Button type="button" variant="secondary" onClick={leggTilRad}>
            <PlusIcon aria-hidden="true" />
            {t.intervjuer.leggTilUtsagn}
          </Button>
        </div>

        <details className="skrivtekst__liminn">
          <summary>
            <FileTextIcon aria-hidden="true" /> {t.intervjuer.limInnHeleTeksten}
          </summary>
          <Field>
            <Label>{t.intervjuer.tekstFelt}</Label>
            <Textarea rows={6} value={limInn} onChange={(e) => setLimInn(e.target.value)} placeholder={t.intervjuer.tekstPlaceholder} />
          </Field>
          <Button type="button" variant="secondary" disabled={!limInn.trim()} onClick={delOppInnlimt}>
            {t.intervjuer.delOpp}
          </Button>
        </details>

        {fyllteRader.length > 0 && (
          <Paragraph data-size="sm" role="status">
            {t.importer.antallYtringer(fyllteRader.length)}
          </Paragraph>
        )}
        {feil && (
          <Paragraph role="alert" className="importkandidat__advarsel">
            {feil}
          </Paragraph>
        )}
      </div>
    </Dialogvindu>
  )
}
