// Opprette/redigere funn — tittel, innsikt, kategori, prioritet,
// anbefalinger, og kobling til ett eller flere temaer og sitater.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOpprettFunnKommando, byggOppdaterFunnKommando, type FunnInput } from '../core/funn-kommandoer'
import { hentTemaIderForFunn, hentSitatIderForFunn, hentFunn } from '../data/funn-repo'
import { hentTemaer } from '../data/tema-repo'
import { hentSitaterForProsjekt, type SitatMedKontekst } from '../data/sitat-repo'
import type { Funn, FunnPrioritet, Tema, Tiltak } from '../domain/types'
import { Button, Field, Fieldset, Label, Paragraph, Select, EXPERIMENTAL_Suggestion as Suggestion, Textarea, Textfield } from '@digdir/designsystemet-react'
import { SitatValg, type SitatValgItem } from '../components/SitatValg'
import { Dialogvindu } from '../components/Dialogvindu'
import { useOnboardingTilstand } from '../onboarding/styring'
import { HexagonGridIcon, PlusIcon, TrashIcon } from '@navikt/aksel-icons'
import { VisIkon } from '../components/ikonvalg'

const PRIORITETER: FunnPrioritet[] = ['lav', 'middels', 'hoy', 'kritisk']

interface FunnskjemaProps {
  prosjektId: string
  funn: Funn | null
  onLukk: () => void
  onFerdig: () => void
}

export function Funnskjema({ prosjektId, funn, onLukk, onFerdig }: FunnskjemaProps) {
  // Under gjennomgangen vises skjemaet utfylt som et eksempel (ingenting lagres før steget som oppretter funnet).
  const eksempel = useOnboardingTilstand().demo !== null && !funn
  const [tittel, setTittel] = useState(funn?.tittel ?? (eksempel ? 'Åpenhet gir tillit' : ''))
  const [innsikt, setInnsikt] = useState(funn?.innsikt ?? (eksempel ? 'Deltakerne følte seg tatt imot og kom raskt i gang.' : ''))
  const startKategori = funn?.kategori ?? (eksempel ? 'Førsteinntrykk' : '')
  // Kategorien er det som står i feltet. Valglisten (Designsystemets Suggestion) tømmer feltet når man går ut av det uten å ha valgt eller trykket Enter,
  // så teksten holdes her og settes tilbake: en kategori man har skrevet, skal ikke forsvinne når man klikker videre.
  const [kategori, setKategori] = useState(startKategori)
  const kategoriFelt = useRef<HTMLInputElement>(null)
  const kategoriRef = useRef(kategori)
  kategoriRef.current = kategori
  const [prioritet, setPrioritet] = useState<FunnPrioritet>(funn?.prioritet ?? 'middels')
  const [anbefalinger, setAnbefalinger] = useState<Tiltak[]>(funn?.anbefalinger ?? [])
  const [nyTiltakTittel, setNyTiltakTittel] = useState('')
  const [nyTiltakBeskrivelse, setNyTiltakBeskrivelse] = useState('')

  const [kategorier, setKategorier] = useState<string[]>([])
  const [temaer, setTemaer] = useState<Tema[]>([])
  const [sitater, setSitater] = useState<SitatMedKontekst[]>([])
  const [valgteTemaer, setValgteTemaer] = useState<Set<string>>(new Set())
  const [valgteSitater, setValgteSitater] = useState<Set<string>>(new Set())
  const [forrigeTemaIder, setForrigeTemaIder] = useState<string[]>([])
  const [forrigeSitatIder, setForrigeSitatIder] = useState<string[]>([])

  // Kategoriene som alt er brukt, tilbys i nedtrekkslisten på kategorifeltet.
  useEffect(() => {
    hentFunn(prosjektId).then((liste) => setKategorier([...new Set(liste.map((f) => f.kategori.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb'))))
  }, [prosjektId])

  useEffect(() => {
    hentTemaer(prosjektId).then((liste) => {
      setTemaer(liste)
      if (eksempel && liste[0]) setValgteTemaer(new Set([liste[0].id]))
    })
    hentSitaterForProsjekt(prosjektId).then((liste) => {
      setSitater(liste)
      if (eksempel) setValgteSitater(new Set(liste.filter((x) => x.stjernemerket).map((x) => x.id)))
    })
    if (funn) {
      hentTemaIderForFunn(funn.id).then((ider) => {
        setForrigeTemaIder(ider)
        setValgteTemaer(new Set(ider))
      })
      hentSitatIderForFunn(funn.id).then((ider) => {
        setForrigeSitatIder(ider)
        setValgteSitater(new Set(ider))
      })
    }
  }, [prosjektId, funn])

  // Sitatene vises delt i fremhevede og andre (se SitatValg).
  const sitatValgItems: SitatValgItem[] = sitater.map((si) => ({
    id: si.id,
    tekst: si.renskeTekst || si.tekst,
    deltaker: si.deltakerKode,
    fremhevet: si.stjernemerket,
    gruppe: si.gruppe,
    tagger: si.tagger,
    temaIder: si.temaer.map((tm) => tm.id),
  }))
  function velgSitater(ider: string[], valgt: boolean) {
    const ny = new Set(valgteSitater)
    for (const id of ider) {
      if (valgt) ny.add(id)
      else ny.delete(id)
    }
    setValgteSitater(ny)
  }

  function toggle(sett: Set<string>, setSett: (s: Set<string>) => void, id: string) {
    const ny = new Set(sett)
    if (ny.has(id)) ny.delete(id)
    else ny.add(id)
    setSett(ny)
  }

  function leggTilAnbefaling() {
    if (!nyTiltakTittel.trim()) return
    setAnbefalinger((forrige) => [...forrige, { tittel: nyTiltakTittel.trim(), beskrivelse: nyTiltakBeskrivelse.trim() }])
    setNyTiltakTittel('')
    setNyTiltakBeskrivelse('')
  }

  function fjernAnbefaling(indeks: number) {
    setAnbefalinger((forrige) => forrige.filter((_, i) => i !== indeks))
  }

  async function lagre() {
    if (!tittel.trim()) return
    const input: FunnInput = { tittel: tittel.trim(), innsikt, kategori: kategori.trim(), prioritet, anbefalinger }
    const behandler = hentKommandoBehandler()
    if (funn) {
      await behandler.utfor(
        byggOppdaterFunnKommando(prosjektId, funn, input, forrigeTemaIder, [...valgteTemaer], forrigeSitatIder, [...valgteSitater]),
      )
    } else {
      const { kommando, funnId } = byggOpprettFunnKommando(prosjektId, input, [...valgteTemaer], [...valgteSitater])
      await behandler.utfor(kommando)
      void funnId
    }
    onFerdig()
  }

  return (
    <Dialogvindu
      tittel={funn ? t.funn.redigerFunnTittel : t.funn.nyttFunnTittel}
      onLukk={onLukk}
      stor
      handlinger={
        <>
          <Button type="submit" form="funnskjema" variant="primary" disabled={!tittel.trim()}>
            {t.koding.lagre}
          </Button>
          <Button type="button" variant="secondary" onClick={onLukk}>
            {t.app.avbryt}
          </Button>
        </>
      }
    >
      <form
        id="funnskjema"
        className="funnskjema"
        onSubmit={(e) => {
          e.preventDefault()
          void lagre()
        }}
      >
        <Textfield label={t.funn.tittelFelt} value={tittel} onChange={(e) => setTittel(e.target.value)} autoFocus required />
        <Field>
          <Label>{t.funn.innsiktFelt}</Label>
          <Textarea rows={4} value={innsikt} onChange={(e) => setInnsikt(e.target.value)} />
        </Field>
        {/* Kategorien skrives inn, og kategoriene som er brukt fra før kan velges fra listen (Designsystemets Suggestion, med samme chevron som de andre valglistene). */}
        <Field>
          <Label>{t.funn.kategoriFelt}</Label>
          {kategorier.length > 0 && <Field.Description>{t.funn.kategoriHjelp}</Field.Description>}
          <Suggestion creatable defaultSelected={startKategori || undefined} onSelectedChange={(valgt) => {
              if (!valgt) return
              kategoriRef.current = valgt.value
              setKategori(valgt.value)
            }}>
            <Suggestion.Input
              ref={kategoriFelt}
              placeholder={t.funn.kategoriPlaceholder}
              autoComplete="off"
              onInput={(e) => {
                // Når man går ut av feltet uten å ha valgt noe, tilbakestiller valglisten feltet (til tidligere valg, eller tomt) med en input-hendelse.
                // Det er ikke noe brukeren har skrevet, så teksten settes rett tilbake: en kategori man har skrevet, beholdes.
                const felt = e.currentTarget
                if (document.activeElement !== felt) {
                  if (felt.value !== kategoriRef.current) felt.value = kategoriRef.current
                  return
                }
                kategoriRef.current = felt.value
                setKategori(felt.value)
              }}
              onBlur={(e) => {
                const felt = e.currentTarget
                window.setTimeout(() => {
                  if (felt.isConnected && felt.value !== kategoriRef.current) felt.value = kategoriRef.current
                }, 0)
              }}
            />
            <Suggestion.Clear
              onPointerDown={() => {
                // Settes før valglisten tømmer feltet, så tømmingen ikke tas for en tilbakestilling.
                kategoriRef.current = ''
                setKategori('')
              }}
              onClick={() => {
                kategoriRef.current = ''
                setKategori('')
              }}
            />
            <Suggestion.Toggle />
            <Suggestion.List>
              <Suggestion.Empty data-empty={t.funn.nyKategoriValg} />
              {kategorier.map((k) => (
                <Suggestion.Option key={k} value={k}>
                  {k}
                </Suggestion.Option>
              ))}
            </Suggestion.List>
          </Suggestion>
        </Field>
        <Field>
          <Label>{t.funn.prioritetFelt}</Label>
          <Select value={prioritet} onChange={(e) => setPrioritet(e.target.value as FunnPrioritet)}>
            {PRIORITETER.map((p) => (
              <option key={p} value={p}>
                {t.funn.prioritetNavn[p]}
              </option>
            ))}
          </Select>
        </Field>

        <Fieldset>
          <Fieldset.Legend>{t.funn.anbefalingerFelt}</Fieldset.Legend>
          <ul className="funnskjema__anbefalinger">
            {anbefalinger.map((a, i) => (
              <li key={i}>
                <span>
                  <strong>{a.tittel}</strong>
                  {a.beskrivelse && <span className="funnskjema__tiltaksbeskrivelse">{a.beskrivelse}</span>}
                </span>
                <Button type="button" variant="secondary" data-color="danger" data-size="sm" onClick={() => fjernAnbefaling(i)}>
                  <TrashIcon aria-hidden="true" />
                  {t.funn.fjernAnbefaling}
                </Button>
              </li>
            ))}
          </ul>
          <div className="funnskjema__nytt-tiltak">
            <Textfield
              label={t.funn.nyAnbefalingFelt}
              value={nyTiltakTittel}
              onChange={(e) => setNyTiltakTittel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  leggTilAnbefaling()
                }
              }}
            />
            <Textfield label={t.funn.nyAnbefalingBeskrivelse} value={nyTiltakBeskrivelse} onChange={(e) => setNyTiltakBeskrivelse(e.target.value)} />
            <Button type="button" variant="secondary" data-size="sm" onClick={leggTilAnbefaling}>
              <PlusIcon aria-hidden="true" />
              {t.funn.leggTilAnbefaling}
            </Button>
          </div>
        </Fieldset>

        <Fieldset>
          <Fieldset.Legend>{t.funn.velgTemaerFelt}</Fieldset.Legend>
          <div className="temaliste__kodevalg">
            {temaer.map((tema) => (
              <Button
                key={tema.id}
                type="button"
                variant={valgteTemaer.has(tema.id) ? 'primary' : 'secondary'}
                data-size="sm"
                aria-pressed={valgteTemaer.has(tema.id)}
                onClick={() => toggle(valgteTemaer, setValgteTemaer, tema.id)}
              >
                <VisIkon ikon={tema.ikon} reserve={<HexagonGridIcon aria-hidden="true" />} />
                {tema.navn}
              </Button>
            ))}
            {temaer.length === 0 && <p>{t.funn.ingenTemaerTilgjengelig}</p>}
          </div>
        </Fieldset>

        <Fieldset>
          <Fieldset.Legend>{t.funn.velgSitaterFelt}</Fieldset.Legend>
          <Paragraph data-size="sm">{t.funn.velgSitaterHjelp}</Paragraph>
          <SitatValg knapperVenstre sitater={sitatValgItems} valgte={valgteSitater} onVelg={velgSitater} valgteTemaIder={valgteTemaer} tomTekst={t.funn.ingenSitaterTilgjengelig} />
        </Fieldset>
      </form>
    </Dialogvindu>
  )
}
