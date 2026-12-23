// Valg av hva som skal med i rapporten. To måter å sette den sammen på:
//  • «Bygg fra funn»: rapporten bygges av funnene (med sitatene som er koblet til dem) og tiltakene.
//  • «Velg selv»: man velger deler, temaer og sitater selv (sitatene ligger i en sammenleggbar del per tema).
// Metode og dokumentasjon fylles ut øverst (RapportStudietekst) og gjelder begge.
import { useState } from 'react'
import { Button, Checkbox, Heading, Paragraph, Tabs, ToggleGroup } from '@digdir/designsystemet-react'
import { ChevronDownIcon, ChevronUpIcon, LightBulbIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { naviger } from '../core/router'
import { SitatValg, type SitatValgItem } from '../components/SitatValg'
import { erTemaMed, type GrunnlagTema, type RapportGrunnlag, type Rapportvalg } from '../eksport/rapport-bygger'

interface Props {
  grunnlag: RapportGrunnlag
  valg: Rapportvalg
  onValg: (valg: Rapportvalg) => void
}

function bytt<T>(liste: T[], verdi: T): T[] {
  return liste.includes(verdi) ? liste.filter((v) => v !== verdi) : [...liste, verdi]
}

interface NodeProps {
  tema: GrunnlagTema
  grunnlag: RapportGrunnlag
  valg: Rapportvalg
  onValg: (valg: Rapportvalg) => void
  /** Åpne temaer: viser alle sitatene eller bare de fremhevede. */
  apne: Map<string, 'alle' | 'fremhevede'>
  settApne: (oppdater: (forrige: Map<string, 'alle' | 'fremhevede'>) => Map<string, 'alle' | 'fremhevede'>) => void
  /** Hurtigvalget som gjelder nå; «fremhevede» viser bare de fremhevede sitatene under temaene. */
  sitatmodus: string
}

/** Ett tema som en sammenleggbar del: avkrysning for temaet, og sitatene (fremhevede først) når den er åpen. */
function Node({ tema, grunnlag, valg, onValg, apne, settApne, sitatmodus }: NodeProps) {
  const med = erTemaMed(grunnlag, valg, tema.id)
  const egenEkskludert = valg.ekskluderteTemaer.includes(tema.id)
  const barn = grunnlag.temaer.filter((b) => b.overordnetId === tema.id).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
  const fremhevede = tema.sitater.filter((s) => s.fremhevet).length
  const inkluderte = new Set(valg.inkluderteSitater)
  const valgteHer = tema.sitater.filter((s) => inkluderte.has(s.id)).length
  const visning = apne.get(tema.id)
  const erApen = visning !== undefined
  const bareFremhevedeModus = sitatmodus === 'fremhevede'
  function sett(ny: 'alle' | 'fremhevede' | null) {
    settApne((v) => {
      const kopi = new Map(v)
      if (ny) kopi.set(tema.id, ny)
      else kopi.delete(tema.id)
      return kopi
    })
  }
  const sitater: SitatValgItem[] = tema.sitater.map((s) => ({ id: s.id, tekst: s.tekst, deltaker: s.deltaker, fremhevet: s.fremhevet, gruppe: s.gruppe, tagger: s.tagger, deaktivert: valg.ekskluderteGrupper.includes(s.gruppe ?? '') }))

  function velg(ider: string[], paa: boolean) {
    const rest = valg.inkluderteSitater.filter((id) => !ider.includes(id))
    onValg({ ...valg, inkluderteSitater: paa ? [...rest, ...ider] : rest })
  }

  return (
    <li className={`rapporttema${med ? '' : ' rapporttema--bort'}`}>
      <div className="rapporttema__hode">
        <Checkbox
          checked={!egenEkskludert}
          label={tema.navn}
          description={t.rapport.sitaterOgFremhevede(tema.sitater.length, fremhevede)}
          onChange={() => onValg({ ...valg, ekskluderteTemaer: bytt(valg.ekskluderteTemaer, tema.id) })}
        />
      </div>
      {med && (
        <>
          {tema.sitater.length === 0 && <p className="rapporttema__hint">{t.rapport.ingenSitater}</p>}
          {tema.sitater.length > 0 && (
            <div className="rapporttema__verktoy">
              <span className="rapporttema__antall">{t.rapport.sitaterValgt(valgteHer, tema.sitater.length)}</span>
              {erApen ? (
                <Button type="button" variant="tertiary" data-size="sm" aria-expanded onClick={() => sett(null)}>
                  <ChevronUpIcon aria-hidden="true" />
                  {t.lerret.skjulUtdrag}
                </Button>
              ) : (
                <>
                  {!bareFremhevedeModus && (
                    <Button type="button" variant="tertiary" data-size="sm" aria-expanded={false} onClick={() => sett('alle')}>
                      <ChevronDownIcon aria-hidden="true" />
                      {tema.sitater.length === 1 ? t.rapport.visSitatet : t.lerret.visAlleUtdrag(tema.sitater.length)}
                    </Button>
                  )}
                  {fremhevede > 0 && (fremhevede < tema.sitater.length || bareFremhevedeModus) && (
                    <Button type="button" variant="tertiary" data-size="sm" aria-expanded={false} onClick={() => sett('fremhevede')}>
                      <ChevronDownIcon aria-hidden="true" />
                      {t.lerret.temaKort.visSitater(fremhevede)}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
          {erApen && tema.sitater.length > 0 && (
            <div className="rapporttema__innhold">
              <SitatValg sitater={sitater} valgte={inkluderte} onVelg={velg} visning={bareFremhevedeModus || visning === 'fremhevede' ? 'fremhevede' : 'alle'} />
            </div>
          )}
          {barn.length > 0 && (
            <ul className="rapportvalg__tre rapporttema__barn">
              {barn.map((b) => (
                <Node key={b.id} tema={b} grunnlag={grunnlag} valg={valg} onValg={onValg} apne={apne} settApne={settApne} sitatmodus={sitatmodus} />
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  )
}

/** Hvilke grupper det finnes sitater fra (og hvor mange), slik at de kan velges med eller bort. */
function GruppeValg({ grunnlag, valg, onValg }: Props) {
  const sitaterEnkeltvis = new Map(grunnlag.temaer.flatMap((tm) => tm.sitater).map((s) => [s.id, s]))
  const antallPerGruppe = new Map<string, number>()
  for (const s of sitaterEnkeltvis.values()) antallPerGruppe.set(s.gruppe ?? '', (antallPerGruppe.get(s.gruppe ?? '') ?? 0) + 1)
  const gruppeValg = grunnlag.grupper.length === 0 ? [] : [...grunnlag.grupper, ...(antallPerGruppe.has('') ? [''] : [])].map((nokkel) => ({ nokkel, antall: antallPerGruppe.get(nokkel) ?? 0 }))
  if (gruppeValg.length === 0) return null
  return (
    <section className="rapportvalg__gruppe">
      <Heading level={3} data-size="2xs">
        {t.rapport.grupperITittel}
      </Heading>
      <Paragraph data-size="sm">{t.rapport.grupperHjelp}</Paragraph>
      {gruppeValg.map((g) => (
        <Checkbox
          key={g.nokkel}
          checked={!valg.ekskluderteGrupper.includes(g.nokkel)}
          label={g.nokkel === '' ? t.grupper.ingen : g.nokkel}
          description={t.rapport.antallSitaterIGruppe(g.antall)}
          onChange={() => onValg({ ...valg, ekskluderteGrupper: bytt(valg.ekskluderteGrupper, g.nokkel) })}
        />
      ))}
    </section>
  )
}

/** Hva som står under hvert sitat: deltakernavn, gruppe og tidspunkt. */
function SitatvisningValg({ valg, onValg, taggNavn }: Pick<Props, 'valg' | 'onValg'> & { taggNavn: string[] }) {
  const v = valg.sitatvisning
  const sett = (del: Partial<typeof v>) => onValg({ ...valg, sitatvisning: { ...v, ...del } })
  return (
    <section className="rapportvalg__gruppe">
      <Heading level={3} data-size="2xs">
        {t.rapport.visUnderSitatene}
      </Heading>
      <Paragraph data-size="sm">{t.rapport.visUnderSitateneHjelp}</Paragraph>
      <Checkbox checked={v.deltaker} label={t.rapport.visDeltaker} onChange={() => sett({ deltaker: !v.deltaker })} />
      <Checkbox checked={v.gruppe} label={t.rapport.visGruppe} description={t.rapport.visGruppeHjelp} onChange={() => sett({ gruppe: !v.gruppe })} />
      <Checkbox checked={v.tidspunkt} label={t.rapport.visTidspunkt} onChange={() => sett({ tidspunkt: !v.tidspunkt })} />
      {taggNavn.map((navn) => (
        <Checkbox key={navn} checked={(v.tagger ?? []).includes(navn)} label={t.rapport.visTagg(navn)} onChange={() => sett({ tagger: (v.tagger ?? []).includes(navn) ? (v.tagger ?? []).filter((x) => x !== navn) : [...(v.tagger ?? []), navn] })} />
      ))}
    </section>
  )
}

/** Deler av rapporten som kan velges bort. «Funn» er alltid med når rapporten bygges av funn. */
function Deler({ grunnlag, valg, onValg }: Props) {
  const ekskluderteFunn = valg.ekskluderteFunn ?? []
  const valgteFunn = grunnlag.funn.filter((f) => !ekskluderteFunn.includes(f.id))
  const antallTiltak = valgteFunn.reduce((sum, f) => sum + f.anbefalinger.length, 0)
  return (
    <section className="rapportvalg__gruppe">
      <Heading level={3} data-size="2xs">
        {t.rapport.delerTittel}
      </Heading>
      <Checkbox
        checked={valg.medFunn && grunnlag.funn.length > 0}
        disabled={grunnlag.funn.length === 0}
        label={t.rapport.funnDel}
        description={grunnlag.funn.length === 0 ? t.rapport.ingenFunn : t.rapport.antallFunnValgt(valgteFunn.length, grunnlag.funn.length)}
        onChange={() => onValg({ ...valg, medFunn: !valg.medFunn })}
      />
      {valg.medFunn && grunnlag.funn.length > 0 && (
        <ul className="rapportvalg__funnvalg" aria-label={t.rapport.velgFunn}>
          {grunnlag.funn.map((f) => (
            <li key={f.id}>
              <Checkbox
                checked={!ekskluderteFunn.includes(f.id)}
                label={f.tittel}
                description={t.rapport.funnOppsummering(f.sitater.length, f.anbefalinger.length)}
                onChange={() => onValg({ ...valg, ekskluderteFunn: bytt(ekskluderteFunn, f.id) })}
              />
            </li>
          ))}
        </ul>
      )}
      <Checkbox
        checked={valg.medTiltak && antallTiltak > 0}
        disabled={antallTiltak === 0}
        label={t.rapport.tiltakDel}
        description={antallTiltak === 0 ? t.rapport.ingenTiltak : t.rapport.tiltakForValgteFunn(antallTiltak)}
        onChange={() => onValg({ ...valg, medTiltak: !valg.medTiltak })}
      />
      {/* Skriver man metodeteksten selv, erstatter den den automatiske teksten om deltakere og analyse. */}
      {!valg.medMetode && <Checkbox checked={valg.medOmfang ?? true} label={t.rapport.omfangDel} description={t.rapport.omfangHjelp} onChange={() => onValg({ ...valg, medOmfang: !(valg.medOmfang ?? true) })} />}
      <Checkbox checked={valg.medTemaVedlegg ?? false} label={t.rapport.vedleggTemaer} description={t.rapport.vedleggTemaerHjelp} onChange={() => onValg({ ...valg, medTemaVedlegg: !(valg.medTemaVedlegg ?? false) })} />
      <Checkbox checked={valg.medKodebok} label={t.rapport.vedleggKodebok} onChange={() => onValg({ ...valg, medKodebok: !valg.medKodebok })} />
    </section>
  )
}

function FunnModus({ grunnlag }: Pick<Props, 'grunnlag'>) {
  if (grunnlag.funn.length === 0) {
    return (
      <div className="rapportvalg__tomt">
        <Paragraph data-size="sm">{t.rapport.funnModusTomt}</Paragraph>
        <Button type="button" variant="secondary" data-size="sm" onClick={() => naviger('funn')}>
          <LightBulbIcon aria-hidden="true" />
          {t.rapport.gaaTilFunn}
        </Button>
      </div>
    )
  }
  return (
    <div className="rapportvalg">
      <section className="rapportvalg__gruppe">
        <Paragraph data-size="sm">{t.rapport.funnModusHjelp}</Paragraph>
        <ul className="rapportvalg__funnliste" aria-label={t.rapport.funnDel}>
          {grunnlag.funn.map((f, i) => (
            <li key={i} className="rapportvalg__funn">
              <strong>{f.tittel}</strong>
              <span>{t.rapport.funnOppsummering(f.sitater.length, f.anbefalinger.length)}</span>
            </li>
          ))}
        </ul>
        <Button type="button" variant="secondary" data-size="sm" onClick={() => naviger('funn')}>
          <LightBulbIcon aria-hidden="true" />
          {t.rapport.endreIFunn}
        </Button>
      </section>
      <Paragraph data-size="sm">{t.rapport.funnModusAlt}</Paragraph>
    </div>
  )
}

function ManueltModus({ grunnlag, valg, onValg }: Props) {
  const [apne, settApne] = useState<Map<string, 'alle' | 'fremhevede'>>(new Map())
  const [sistValgt, setSistValgt] = useState('')
  const alleSitatIder = grunnlag.temaer.flatMap((tm) => tm.sitater.map((s) => s.id))
  const hovedtemaer = grunnlag.temaer.filter((tm) => tm.overordnetId === null).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
  // Hvilken av de tre hurtigvalgene som gjelder akkurat nå (tom streng når valget er satt sammen sitat for sitat).
  const fremhevedeIder = grunnlag.temaer.flatMap((tm) => tm.sitater.filter((s) => s.fremhevet).map((s) => s.id))
  const valgteSett = new Set(valg.inkluderteSitater.filter((id) => alleSitatIder.includes(id)))
  const valgteAntall = valgteSett.size
  const erLik = (ider: string[]) => ider.length === valgteSett.size && ider.every((id) => valgteSett.has(id))
  // Passer flere hurtigvalg på det som er valgt (f.eks. når alle sitater er fremhevet), vises det man sist trykket på.
  const passer = [
    ...(alleSitatIder.length > 0 && erLik(alleSitatIder) ? ['alle'] : []),
    // «Bare fremhevede» gjelder også når ingenting er fremhevet ennå (da er det samme som ingen sitater); det man trykket på, blir stående.
    ...(erLik(fremhevedeIder) ? ['fremhevede'] : []),
    ...(valgteAntall === 0 ? ['ingen'] : []),
  ]
  const sitatvalg = passer.includes(sistValgt) ? sistValgt : (passer[0] ?? '')
  return (
    <div className="rapportvalg">
      <Deler grunnlag={grunnlag} valg={valg} onValg={onValg} />
      <SitatvisningValg valg={valg} onValg={onValg} taggNavn={grunnlag.taggNavn ?? []} />
      <GruppeValg grunnlag={grunnlag} valg={valg} onValg={onValg} />
      <section className="rapportvalg__gruppe">
        <Heading level={3} data-size="2xs">
          {t.rapport.temaerOgSitater}
        </Heading>
        <Paragraph data-size="sm">{t.rapport.temaerOgSitaterHjelp}</Paragraph>
        <div className="rapportvalg__hurtig">
          <ToggleGroup
            value={sitatvalg}
            onChange={(v) => {
              setSistValgt(v)
              if (v === 'fremhevede') onValg({ ...valg, inkluderteSitater: fremhevedeIder })
              else if (v === 'alle') onValg({ ...valg, inkluderteSitater: alleSitatIder })
              else if (v === 'ingen') onValg({ ...valg, inkluderteSitater: [] })
            }}
            aria-label={t.rapport.sitatvalgEtikett}
            data-size="sm"
          >
            <ToggleGroup.Item value="alle">{t.rapport.alleSitater}</ToggleGroup.Item>
            <ToggleGroup.Item value="fremhevede">{t.rapport.bareFremhevede}</ToggleGroup.Item>
            <ToggleGroup.Item value="ingen">{t.rapport.ingenSitaterKnapp}</ToggleGroup.Item>
          </ToggleGroup>
        </div>
        <Paragraph data-size="sm" role="status">
          {sitatvalg === '' ? `${t.rapport.sitatvalgEgendefinert} ` : ''}
          {t.rapport.sitatvalgSum(valgteAntall, alleSitatIder.length)}
        </Paragraph>
        {hovedtemaer.length === 0 ? (
          <Paragraph data-size="sm">{t.rapport.ingenTemaer}</Paragraph>
        ) : (
          <ul className="rapportvalg__tre">
            {hovedtemaer.map((tm) => (
              <Node key={tm.id} tema={tm} grunnlag={grunnlag} valg={valg} onValg={onValg} apne={apne} settApne={settApne} sitatmodus={sitatvalg} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export function RapportValg({ grunnlag, valg, onValg }: Props) {
  return (
    <Tabs value={valg.modus} onChange={(m) => onValg({ ...valg, modus: m as Rapportvalg['modus'] })} data-size="sm" className="rapportvalg__faner">
      <Tabs.List>
        <Tabs.Tab value="funn">{t.rapport.modusFunn}</Tabs.Tab>
        <Tabs.Tab value="manuelt">{t.rapport.modusManuelt}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="funn">
        <FunnModus grunnlag={grunnlag} />
      </Tabs.Panel>
      <Tabs.Panel value="manuelt">
        <ManueltModus grunnlag={grunnlag} valg={valg} onValg={onValg} />
      </Tabs.Panel>
    </Tabs>
  )
}
