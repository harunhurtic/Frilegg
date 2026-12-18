// «Filtrer etter» over dataoversikten: én gruppe (nedtrekksliste), og flere demografier (meny med avkrysning).
// Flere verdier av samme demografi er alternativer («Alder: 34» eller «Alder: 35»); ulike demografier må alle stemme.
import { useId } from 'react'
import { Button, Dropdown, Select } from '@digdir/designsystemet-react'
import { CheckmarkIcon, ChevronDownIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { taggTekst, type Tagg } from '../domain/tagger'

export interface Demografivalg {
  navn: string
  verdi: string
}

export const demografiNokkel = (v: Demografivalg) => `${v.navn}\u0000${v.verdi}`

/** Om deltakerens demografi passer med valgene. */
export function passerDemografi(tagger: Tagg[], valgte: Demografivalg[]): boolean {
  const navn = new Set(valgte.map((v) => v.navn))
  for (const n of navn) {
    const ok = valgte.some((v) => v.navn === n && tagger.some((tg) => tg.navn === n && tg.verdi === v.verdi))
    if (!ok) return false
  }
  return true
}

interface Props {
  grupper: string[]
  gruppe: string
  onGruppe: (g: string) => void
  /** Alle demografiene i prosjektet (navn og verdi). */
  demografi: Demografivalg[]
  valgte: Demografivalg[]
  onValgte: (v: Demografivalg[]) => void
}

export function Intervjufilter({ grupper, gruppe, onGruppe, demografi, valgte, onValgte }: Props) {
  const menyId = useId()
  const navn = [...new Set(demografi.map((d) => d.navn))]
  const erValgt = (d: Demografivalg) => valgte.some((v) => demografiNokkel(v) === demografiNokkel(d))
  const veksle = (d: Demografivalg) => onValgte(erValgt(d) ? valgte.filter((v) => demografiNokkel(v) !== demografiNokkel(d)) : [...valgte, d])
  return (
    <div className="intervjuliste__filter" role="group" aria-label={t.grupper.filtrer}>
      <span className="intervjuliste__filter-tittel">{t.grupper.filtrer}</span>
      {grupper.length > 0 && (
        <Select data-size="sm" aria-label={t.grupper.tittel} value={gruppe} onChange={(e) => onGruppe(e.target.value)}>
          <option value="">{t.grupper.alle}</option>
          {grupper.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </Select>
      )}
      {demografi.length > 0 && (
        <>
          <Button type="button" variant="secondary" data-size="sm" className="intervjufilter__valg" popovertarget={menyId} aria-haspopup="menu" aria-label={t.tagger.tittel}>
            <span>{valgte.length > 0 ? t.tagger.filterAntall(valgte.length) : t.tagger.alleDemografi}</span>
            <ChevronDownIcon aria-hidden="true" />
          </Button>
          <Dropdown id={menyId} placement="bottom-start" className="gruppemeny">
            <Dropdown.Heading>{t.tagger.filterTittel}</Dropdown.Heading>
            {navn.map((n) => (
              <Dropdown.List key={n} aria-label={n}>
                <Dropdown.Item>
                  <span className="intervjuliste__filter-navn">{n}</span>
                </Dropdown.Item>
                {demografi
                  .filter((d) => d.navn === n)
                  .map((d) => (
                    <Dropdown.Item key={d.verdi}>
                      <Dropdown.Button aria-label={taggTekst(d)} aria-pressed={erValgt(d)} onClick={() => veksle(d)}>
                        {erValgt(d) ? <CheckmarkIcon aria-hidden="true" /> : null}
                        {d.verdi}
                      </Dropdown.Button>
                    </Dropdown.Item>
                  ))}
              </Dropdown.List>
            ))}
            {valgte.length > 0 && (
              <Dropdown.List>
                <Dropdown.Item>
                  <Dropdown.Button onClick={() => onValgte([])}>{t.tagger.fjernValg}</Dropdown.Button>
                </Dropdown.Item>
              </Dropdown.List>
            )}
          </Dropdown>
        </>
      )}
    </div>
  )
}
