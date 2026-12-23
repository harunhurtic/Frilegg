// Valg av sitater som brukes både i rapporten og når man kobler sitater til et funn: én liste, med de fremhevede (stjernen) øverst og
// merket med stjerne. «Alle» / «Fremhevede» filtrerer listen, og «Velg alle» / «Fjern alle» gjelder det som vises.
import { useState } from 'react'
import { Button, Checkbox, ToggleGroup } from '@digdir/designsystemet-react'
import { StarFillIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { medDeltakerInfo } from '../domain/tagger'

export interface SitatValgItem {
  id: string
  tekst: string
  /** Deltakerkoden (f.eks. P01), eller null. */
  deltaker: string | null
  fremhevet: boolean
  gruppe: string | null
  /** Taggene til deltakeren (navn → verdi). */
  tagger?: Record<string, string>
  /** Kan ikke velges (f.eks. fordi gruppen er valgt bort). */
  deaktivert?: boolean
  /** Temaene sitatet hører til (for «Fra valgte temaer»). */
  temaIder?: string[]
}

interface Props {
  /** «Velg alle» og «Fjern alle» står til venstre (under valget), ikke helt til høyre. */
  knapperVenstre?: boolean
  sitater: SitatValgItem[]
  valgte: ReadonlySet<string>
  onVelg: (ider: string[], valgt: boolean) => void
  /** Vises når det ikke finnes noen sitater. */
  tomTekst?: string
  /** Styrer visningen utenfra (alle eller bare de fremhevede); da vises ikke valget «Alle / Fremhevede» her. */
  visning?: 'alle' | 'fremhevede'
  /** Temaene som er valgt. Når den er gitt, finnes valget «Fra valgte temaer» (standard så lenge minst ett tema er valgt) ved siden av «Alle» og «Fremhevede». */
  valgteTemaIder?: ReadonlySet<string>
}

function Rad({ s, valgt, onVelg }: { s: SitatValgItem; valgt: boolean; onVelg: Props['onVelg'] }) {
  return (
    <li className={`sitatvalg__rad${valgt ? ' sitatvalg__rad--valgt' : ''}`}>
      <Checkbox
        checked={valgt && !s.deaktivert}
        disabled={s.deaktivert}
        onChange={() => onVelg([s.id], !valgt)}
        label={
          <span className="sitatvalg__sitat">
            <span className="sitatvalg__tekst">
              {s.fremhevet && <StarFillIcon aria-label={t.sitatvalg.fremhevetSitat} className="sitatvalg__stjerne" />}
              «{s.tekst}»
            </span>
            <span className="sitatvalg__meta">
              <span className="sitatvalg__deltaker">{medDeltakerInfo(s.deltaker ?? t.sitatvalg.ukjentDeltaker, s.gruppe, s.tagger)}</span>
            </span>
          </span>
        }
      />
    </li>
  )
}

type Visning = 'tema' | 'alle' | 'fremhevede'

export function SitatValg({ sitater, valgte, onVelg, tomTekst, visning: ytreVisning, valgteTemaIder, knapperVenstre }: Props) {
  const [indreVisning, setVisning] = useState<Visning | null>(null)
  if (sitater.length === 0) return tomTekst ? <p className="sitatvalg__tom">{tomTekst}</p> : null
  const harFremhevede = sitater.some((s) => s.fremhevet)
  const medTemavalg = valgteTemaIder !== undefined
  // Standard er sitatene fra de valgte temaene (når noen er valgt), ellers alle.
  const standard: Visning = medTemavalg && valgteTemaIder.size > 0 ? 'tema' : 'alle'
  const visning: Visning = ytreVisning ?? (indreVisning === 'tema' && standard !== 'tema' ? 'alle' : (indreVisning ?? standard))
  // Fremhevede øverst, ellers i den rekkefølgen de kom i.
  const sortert = [...sitater.filter((s) => s.fremhevet), ...sitater.filter((s) => !s.fremhevet)]
  // Sitater som alt er valgt blir stående i listen, også når de ikke passer til visningen.
  const synlige =
    visning === 'fremhevede'
      ? sortert.filter((s) => s.fremhevet || valgte.has(s.id))
      : visning === 'tema'
        ? sortert.filter((s) => valgte.has(s.id) || (s.temaIder ?? []).some((id) => valgteTemaIder?.has(id)))
        : sortert
  const mulige = synlige.filter((s) => !s.deaktivert)
  const antallValgteSynlige = mulige.filter((s) => valgte.has(s.id)).length
  const antallValgte = sitater.filter((s) => valgte.has(s.id) && !s.deaktivert).length
  return (
    <div className="sitatvalg">
      <div className={`sitatvalg__verktoy${knapperVenstre ? ' sitatvalg__verktoy--venstre' : ''}`}>
        <span className="sitatvalg__antall" role="status">
          {t.sitatvalg.antallValgt(antallValgte, sitater.length)}
        </span>
        {(harFremhevede || medTemavalg) && !ytreVisning && (
          <ToggleGroup value={visning} onChange={(v) => setVisning(v as Visning)} data-size="sm" aria-label={t.sitatvalg.vis}>
            {medTemavalg && <ToggleGroup.Item value="tema">{t.sitatvalg.visFraTemaer}</ToggleGroup.Item>}
            <ToggleGroup.Item value="alle">{t.sitatvalg.visAlle}</ToggleGroup.Item>
            {harFremhevede && (
              <ToggleGroup.Item value="fremhevede">
                <StarFillIcon aria-hidden="true" className="sitatvalg__stjerne" />
                {t.sitatvalg.visFremhevede}
              </ToggleGroup.Item>
            )}
          </ToggleGroup>
        )}
        <div className="sitatvalg__knapper">
          <Button type="button" variant="secondary" data-size="sm" disabled={antallValgteSynlige === mulige.length} onClick={() => onVelg(mulige.map((s) => s.id), true)}>
            {t.sitatvalg.velgAlle}
          </Button>
          <Button type="button" variant="tertiary" data-size="sm" disabled={antallValgteSynlige === 0} onClick={() => onVelg(mulige.map((s) => s.id), false)}>
            {t.sitatvalg.fjernAlle}
          </Button>
        </div>
      </div>
      <ul className="sitatvalg__liste">
        {synlige.map((s) => (
          <Rad key={s.id} s={s} valgt={valgte.has(s.id)} onVelg={onVelg} />
        ))}
      </ul>
      {!harFremhevede && <p className="sitatvalg__hint">{t.sitatvalg.ingenFremhevede}</p>}
    </div>
  )
}
