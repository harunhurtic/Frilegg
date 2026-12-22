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
}

interface Props {
  sitater: SitatValgItem[]
  valgte: ReadonlySet<string>
  onVelg: (ider: string[], valgt: boolean) => void
  /** Vises når det ikke finnes noen sitater. */
  tomTekst?: string
  /** Styrer visningen utenfra (alle eller bare de fremhevede); da vises ikke valget «Alle / Fremhevede» her. */
  visning?: 'alle' | 'fremhevede'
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

export function SitatValg({ sitater, valgte, onVelg, tomTekst, visning: ytreVisning }: Props) {
  const [indreVisning, setVisning] = useState<'alle' | 'fremhevede'>('alle')
  const visning = ytreVisning ?? indreVisning
  if (sitater.length === 0) return tomTekst ? <p className="sitatvalg__tom">{tomTekst}</p> : null
  const harFremhevede = sitater.some((s) => s.fremhevet)
  // Fremhevede øverst, ellers i den rekkefølgen de kom i.
  const sortert = [...sitater.filter((s) => s.fremhevet), ...sitater.filter((s) => !s.fremhevet)]
  const synlige = harFremhevede && visning === 'fremhevede' ? sortert.filter((s) => s.fremhevet) : sortert
  const mulige = synlige.filter((s) => !s.deaktivert)
  const antallValgteSynlige = mulige.filter((s) => valgte.has(s.id)).length
  const antallValgte = sitater.filter((s) => valgte.has(s.id) && !s.deaktivert).length
  return (
    <div className="sitatvalg">
      <div className="sitatvalg__verktoy">
        <span className="sitatvalg__antall" role="status">
          {t.sitatvalg.antallValgt(antallValgte, sitater.length)}
        </span>
        {harFremhevede && !ytreVisning && (
          <ToggleGroup value={visning} onChange={(v) => setVisning(v as 'alle' | 'fremhevede')} data-size="sm" aria-label={t.sitatvalg.vis}>
            <ToggleGroup.Item value="alle">{t.sitatvalg.visAlle}</ToggleGroup.Item>
            <ToggleGroup.Item value="fremhevede">
              <StarFillIcon aria-hidden="true" className="sitatvalg__stjerne" />
              {t.sitatvalg.visFremhevede}
            </ToggleGroup.Item>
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
