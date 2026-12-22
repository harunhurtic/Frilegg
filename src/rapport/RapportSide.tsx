// Rapportsiden: velg hva som skal med (venstre), se rapporten slik den blir
// (høyre), og last ned. Rapporten bygges automatisk av temaene, sitatene og
// undertemaene i prosjektet — ingenting settes sammen for hånd.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Checkbox, Field, Heading, Label, Paragraph, Select, ToggleGroup } from '@digdir/designsystemet-react'
import { hentAktivAnalyseId, settAktivAnalyseId } from '../core/analyse-kontekst'
import { sikreAnalyser } from '../data/analyse-repo'
import { ANALYSE_LAGRINGSNOKKEL } from '../faner/Analysefaner'
import type { Analyse } from '../domain/types'
import { t } from '../i18n'
import { byggRapportinnhold, hentRapportgrunnlag, standardValg, valgForBygging, type RapportGrunnlag, type Rapportvalg } from '../eksport/rapport-bygger'
import { RapportValg } from './RapportValg'
import { RapportStudietekst } from './RapportStudietekst'
import { EksportMeny } from './EksportMeny'
import { FormatForhandsvisning } from './FormatForhandsvisning'
import { FORMATER, formatInfo, type Format } from './format'

interface Props {
  prosjektId: string
  prosjektNavn: string
  versjon: number
}

export function RapportSide({ prosjektId, prosjektNavn, versjon }: Props) {
  const [grunnlag, setGrunnlag] = useState<RapportGrunnlag | null>(null)
  const [valg, setValg] = useState<Rapportvalg | null>(null)
  const forrigeAntallFunn = useRef<number | null>(null)
  const forrigeFremhevede = useRef<Set<string> | null>(null)
  const [format, setFormat] = useState<Format>('pdf')
  const [kartMedSitater, setKartMedSitater] = useState(false)
  const [analyser, setAnalyser] = useState<Analyse[]>([])
  const [analyseId, setAnalyseId] = useState(hentAktivAnalyseId())
  const [lesPaaNytt, setLesPaaNytt] = useState(0)
  const [mobilVisning, setMobilVisning] = useState<'velg' | 'forhandsvis'>('forhandsvis')

  useEffect(() => {
    sikreAnalyser(prosjektId).then(setAnalyser)
  }, [prosjektId])

  function velgAnalyse(id: string) {
    settAktivAnalyseId(id)
    localStorage.setItem(ANALYSE_LAGRINGSNOKKEL + prosjektId, id)
    forrigeFremhevede.current = null
    setValg(null)
    setAnalyseId(id)
  }

  useEffect(() => {
    let avbrutt = false
    hentRapportgrunnlag(prosjektId).then((g) => {
      if (avbrutt) return
      setGrunnlag(g)
      const nyeFunn = forrigeAntallFunn.current !== null && g.funn.length > forrigeAntallFunn.current
      forrigeAntallFunn.current = g.funn.length
      // Sitater som er fremhevet siden sist, tas med automatisk.
      const fremhevede = new Set(g.temaer.flatMap((tm) => tm.sitater.filter((s) => s.fremhevet).map((s) => s.id)))
      const nyeFremhevede = forrigeFremhevede.current ? [...fremhevede].filter((id) => !forrigeFremhevede.current!.has(id)) : []
      forrigeFremhevede.current = fremhevede
      // Behold brukerens valg ved ny lasting; nye temaer og sitater får standardvalg.
      setValg((forrige) => {
        const standard = standardValg(g)
        if (!forrige) return standard
        const kjente = new Set(g.temaer.flatMap((tm) => tm.sitater.map((s) => s.id)))
        return { ...forrige, medFunn: nyeFunn ? true : forrige.medFunn, inkluderteSitater: [...new Set([...forrige.inkluderteSitater.filter((id) => kjente.has(id)), ...nyeFremhevede])] }
      })
    })
    return () => {
      avbrutt = true
    }
  }, [prosjektId, versjon, analyseId, lesPaaNytt])

  // Bygges rapporten fra funn, er alt med og kan ikke endres her; bare «Velg selv» bruker det man har valgt.
  const bygge = useMemo(() => (grunnlag && valg ? valgForBygging(grunnlag, valg) : null), [grunnlag, valg])
  const innhold = useMemo(() => (grunnlag && bygge ? byggRapportinnhold(grunnlag, bygge, null) : null), [grunnlag, bygge])

  if (!grunnlag || !valg || !bygge || !innhold) return <p aria-busy="true">{t.rapport.laster}</p>

  return (
    <div className="rapportside" data-visning={mobilVisning}>
      <div className="rapportside__topp">
        <div>
          <Heading level={2} data-size="md" className="skjult-visuelt">
            {t.rapport.tittel}
          </Heading>
          <Paragraph data-size="sm">{t.rapport.hjelp}</Paragraph>
        </div>
        {analyser.length > 1 && (
          <Field className="rapportside__analyse">
            <Label>{t.rapport.byggerPaAnalyse}</Label>
            <Select value={analyseId} onChange={(e) => velgAnalyse(e.target.value)}>
              {analyser.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.navn}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>

      <ToggleGroup className="rapportside__veksler" value={mobilVisning} onChange={(v) => setMobilVisning(v as 'velg' | 'forhandsvis')} aria-label={t.rapport.visning} data-size="sm">
        <ToggleGroup.Item value="velg">{t.rapport.velgInnhold}</ToggleGroup.Item>
        <ToggleGroup.Item value="forhandsvis">{t.rapport.forhandsvisning}</ToggleGroup.Item>
      </ToggleGroup>

      <div className="rapportside__kolonner">
        <section className="rapportside__valg" aria-label={t.rapport.velgInnhold}>
          <Heading level={3} data-size="xs">
            {t.rapport.velgInnhold}
          </Heading>
          <RapportStudietekst prosjektId={prosjektId} valg={valg} onValg={setValg} onLagret={() => setLesPaaNytt((v) => v + 1)} />
          <RapportValg grunnlag={grunnlag} valg={valg} onValg={setValg} />
        </section>
        <section className="rapportside__forhandsvisning" aria-label={t.rapport.forhandsvisning}>
          <Heading level={3} data-size="xs">
            {t.rapport.forhandsvisning}
          </Heading>
          <div className="rapportside__formater" role="radiogroup" aria-label={t.rapport.velgFormat}>
            {FORMATER.map((f) => (
              <label key={f.format} className={`formatvalg${f.format === format ? ' formatvalg--valgt' : ''}`}>
                <input type="radio" name="rapportformat" value={f.format} checked={f.format === format} onChange={() => setFormat(f.format)} />
                {f.ikon}
                <span>{f.navn}</span>
              </label>
            ))}
          </div>
          {/* Forklaringen står først, og Last ned-knappen under den til høyre (samme sted for alle formater). */}
          <div className="rapportside__formatlinje">
            <Paragraph data-size="sm">
              {formatInfo(format).hjelp}
              {!formatInfo(format).brukerValg && ` · ${t.rapport.gjelderHeleProsjektet}`}
            </Paragraph>
            <div className="rapportside__nedlasting">
              {(format === 'kart-png' || format === 'kart-pdf') && (
                <Checkbox
                  checked={kartMedSitater}
                  onChange={(e) => setKartMedSitater(e.target.checked)}
                  label={t.rapport.kartMedSitater}
                  description={t.rapport.kartMedSitaterHjelp}
                />
              )}
              <div className="rapportside__lastned">
                <EksportMeny prosjektId={prosjektId} prosjektNavn={prosjektNavn} grunnlag={grunnlag} valg={bygge} format={format} kartMedSitater={kartMedSitater} />
              </div>
            </div>
          </div>
          <FormatForhandsvisning format={format} innhold={innhold} prosjektId={prosjektId} kartMedSitater={kartMedSitater} />
        </section>
      </div>
    </div>
  )
}
