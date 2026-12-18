// Viser fremdrift for alle filer i transkriberingskøen. Hver jobb har en tydelig rad med
// pause/fortsett, «Start nå» og fjern. I køen under et prosjekt vises jobbene fra alle prosjekter,
// gruppert etter prosjektnavn, så man kan styre transkriberinger på tvers av prosjekter.
import { Fragment, useState, type ReactNode } from 'react'
import { Button } from '@digdir/designsystemet-react'
import { PauseIcon, PlayIcon, TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { sorterKoJobber, type KoJobb } from './ko'
import { BekreftDialog } from '../components/BekreftDialog'
import { koStatusTekst } from './useKoJobber'

/** Bekreftelse før en jobb tas ut av køen (en jobb som er i gang mister det som er transkribert så langt). */
export function BekreftFjernJobb({ jobb, onBekreft, onAvbryt }: { jobb: KoJobb; onBekreft: () => void; onAvbryt: () => void }) {
  const harFremdrift = jobb.status === 'transkriberer' || (jobb.fremdrift ?? 0) > 0
  return (
    <BekreftDialog
      tittel={t.transkribering.fjernJobbTittel(jobb.navn)}
      tekst={harFremdrift ? t.transkribering.fjernJobbTekstFremdrift : t.transkribering.fjernJobbTekstVenter}
      bekreftTekst={t.transkribering.fjernJobbBekreft}
      onBekreft={onBekreft}
      onAvbryt={onAvbryt}
    />
  )
}

interface TranskriberingskoVisningProps {
  jobber: KoJobb[]
  onFjern: (id: string) => void
  onProverIgjen?: (id: string) => void
  /** Styring av enkeltjobber (pause, fortsett, «Start nå»). Uten disse vises bare «Fjern». */
  onPauseJobb?: (id: string) => void
  onFortsettJobb?: (id: string) => void
  onStartNa?: (id: string) => void
  /** Grupperer jobbene etter prosjekt. Jobber uten prosjekt hører til det gjeldende. */
  prosjekter?: { gjeldendeId: string; navn: Record<string, string> }
  /** Vises i stedet for ingenting når køen er tom (oversikten i prosjektet). */
  tomTekst?: string
  /** Tekst under tittelen, f.eks. en oppsummering. */
  merknad?: ReactNode
  /** Utelater tittelen (når visningen ligger i en dialog som allerede har den). */
  skjulTittel?: boolean
}

function formaterTid(sekunder: number): string {
  const total = Math.max(0, Math.floor(sekunder))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export function TranskriberingskoVisning({
  jobber,
  onFjern,
  onProverIgjen,
  onPauseJobb,
  onFortsettJobb,
  onStartNa,
  prosjekter,
  tomTekst,
  merknad,
  skjulTittel,
}: TranskriberingskoVisningProps) {
  const [fjernKandidat, setFjernKandidat] = useState<string | null>(null)
  if (jobber.length === 0 && !tomTekst) return null

  const enkeltstyring = Boolean(onPauseJobb && onFortsettJobb)

  // Ferdige transkripsjoner står øverst (den som ble ferdig sist først); resten beholder rekkefølgen i køen.
  const erFerdig = (j: KoJobb) => j.status === 'ferdig'
  const jobberSortert = sorterKoJobber(jobber)

  // Grupper etter prosjekt (det gjeldende først), ellers én liste uten overskrift.
  const grupper: { id: string | null; navn: string | null; jobber: KoJobb[] }[] = []
  if (prosjekter) {
    const idFor = (j: KoJobb) => j.maal?.prosjektId ?? prosjekter.gjeldendeId
    const ider = [...new Set(jobberSortert.map(idFor))].sort((a, b) => Number(b === prosjekter.gjeldendeId) - Number(a === prosjekter.gjeldendeId))
    for (const id of ider) grupper.push({ id, navn: prosjekter.navn[id] ?? '…', jobber: jobberSortert.filter((j) => idFor(j) === id) })
  } else grupper.push({ id: null, navn: null, jobber: jobberSortert })

  function rad(jobb: KoJobb) {
    const kjorer = jobb.status === 'transkriberer'
    const andel = jobb.fremdrift != null ? jobb.fremdrift : 0
    const erPauset = jobb.status === 'ventende' && jobb.pauset
    return (
      <li key={jobb.id} className="transkriberingsko__jobb">
        <div className="transkriberingsko__hoved">
          <span className="transkriberingsko__navn">{jobb.navn}</span>
          <span className={`transkriberingsko__status transkriberingsko__status--${jobb.status}`}>{koStatusTekst(jobb, t.transkribering.status)}</span>
        </div>
        {(kjorer || (jobb.status === 'ventende' && andel > 0)) && (
          <div className="transkriberingsko__fremdrift">
            <progress className="transkribering__fremdrift" value={kjorer && jobb.fase === 'laster-modell' ? undefined : andel} max={1} aria-label={`${t.editor.transkriberer} ${jobb.navn}`} />
            {jobb.varighetSekunder > 0 && jobb.fase !== 'laster-modell' && (
              <span className="transkriberingsko__tid">{t.transkribering.tidAvOpptak(formaterTid(andel * jobb.varighetSekunder), formaterTid(jobb.varighetSekunder))}</span>
            )}
            {kjorer && jobb.fase === 'laster-modell' && <span className="transkriberingsko__tid">{t.editor.lasterModell}</span>}
          </div>
        )}
        {jobb.status === 'feil' && <span className="importkandidat__advarsel">{t.transkribering.feilmelding(jobb.feilmelding ?? '')}</span>}
        <div className="transkriberingsko__knapper">
          {jobb.status === 'feil' && onProverIgjen && (
            <Button type="button" variant="primary" data-size="sm" onClick={() => onProverIgjen(jobb.id)}>
              {t.transkribering.proverIgjen}
            </Button>
          )}
          {/* Bare jobben som går kan pauses. En som venter på tur har ikke begynt, og en som er pauset kan bare fortsettes. */}
          {enkeltstyring && kjorer && (
            <Button type="button" variant="secondary" data-size="sm" aria-label={t.transkribering.koJobbEtikett(jobb.navn, t.transkribering.koJobbPause)} onClick={() => onPauseJobb!(jobb.id)}>
              <PauseIcon aria-hidden="true" />
              {t.transkribering.koJobbPause}
            </Button>
          )}
          {enkeltstyring && erPauset && (
            <Button type="button" variant="secondary" data-size="sm" aria-label={t.transkribering.koJobbEtikett(jobb.navn, t.transkribering.koJobbFortsett)} onClick={() => onFortsettJobb!(jobb.id)}>
              <PlayIcon aria-hidden="true" />
              {t.transkribering.koJobbFortsett}
            </Button>
          )}
          {onStartNa && jobb.status === 'ventende' && !erPauset && (
            <Button type="button" variant="secondary" data-size="sm" aria-label={t.transkribering.koJobbEtikett(jobb.navn, t.transkribering.koStartNa)} onClick={() => onStartNa(jobb.id)}>
              {t.transkribering.koStartNa}
            </Button>
          )}
          {jobb.status === 'ferdig' && (
            <Button type="button" variant="tertiary" data-color="danger" data-size="sm" aria-label={t.transkribering.koJobbEtikett(jobb.navn, t.transkribering.fjernFerdig)} onClick={() => onFjern(jobb.id)}>
              <TrashIcon aria-hidden="true" />
              {t.transkribering.fjernFerdig}
            </Button>
          )}
          {(jobb.status === 'ventende' || jobb.status === 'feil' || (enkeltstyring && kjorer)) && (
            <Button type="button" variant="tertiary" data-color="danger" data-size="sm" aria-label={t.transkribering.koJobbEtikett(jobb.navn, t.transkribering.fjernFraKo)} onClick={() => setFjernKandidat(jobb.id)}>
              <TrashIcon aria-hidden="true" />
              {t.transkribering.fjernFraKo}
            </Button>
          )}
        </div>
      </li>
    )
  }

  return (
    <div className="transkriberingsko">
      <div className="transkriberingsko__header">
        {!skjulTittel && <h3>{t.transkribering.koTittel}</h3>}
      </div>
      {merknad}
      {jobber.filter(erFerdig).length > 1 && (
        <div>
          <Button type="button" variant="tertiary" data-color="danger" data-size="sm" onClick={() => jobber.filter(erFerdig).forEach((j) => onFjern(j.id))}>
            <TrashIcon aria-hidden="true" />
            {t.transkribering.fjernAlleFerdige}
          </Button>
        </div>
      )}
      {jobber.length === 0 && <p className="transkriberingsko__tom">{tomTekst}</p>}
      {grupper.map((g) => (
        <Fragment key={g.id ?? 'alle'}>
          {g.navn !== null && (
            <section className="transkriberingsko__gruppe" aria-label={g.navn}>
              <h4 className="transkriberingsko__prosjekt">
                {g.navn} <span className="transkriberingsko__antall">{t.transkribering.koAntallIProsjekt(g.jobber.length)}</span>
              </h4>
              <ul className="transkriberingsko__liste">{g.jobber.map(rad)}</ul>
            </section>
          )}
          {g.navn === null && <ul className="transkriberingsko__liste">{g.jobber.map(rad)}</ul>}
        </Fragment>
      ))}
      {fjernKandidat && jobber.some((j) => j.id === fjernKandidat) && (
        <BekreftFjernJobb
          jobb={jobber.find((j) => j.id === fjernKandidat)!}
          onBekreft={() => {
            onFjern(fjernKandidat)
            setFjernKandidat(null)
          }}
          onAvbryt={() => setFjernKandidat(null)}
        />
      )}
    </div>
  )
}
