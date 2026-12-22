// Demografi til en deltaker (tagger med navn og verdi: «Alder: 34», «Kjønn: kvinne»,), på samme måte som
// gruppen: «Legg til» åpner en meny med demografiene som finnes i prosjektet og «Ny demografi …» (som åpner et vindu for navn og verdi), og
// hver demografi er en tagg som er en knapp med meny (velg en annen verdi, skriv en ny, eller fjern).
import { useId, useState } from 'react'
import { Button, Dropdown, Textfield } from '@digdir/designsystemet-react'
import { CheckmarkIcon, ChevronDownIcon, PencilIcon, PlusIcon, TagIcon, TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { taggTekst, type Tagg } from '../domain/tagger'
import { Dialogvindu } from './Dialogvindu'

interface Props {
  tagger: Tagg[]
  /** Navn og verdier som allerede er brukt i prosjektet (til forslag og valg). */
  forslag: Map<string, string[]>
  /** Setter demografien, eller fjerner den når verdi er null. */
  onSett: (navn: string, verdi: string | null) => void
}

function lukkMeny(id: string) {
  ;(document.getElementById(id) as (HTMLElement & { hidePopover?: () => void }) | null)?.hidePopover?.()
}

type DialogTilstand = { navn: string; verdi: string; nytt: boolean; navnLaast: boolean }

export function TaggVelger({ tagger, forslag, onSett }: Props) {
  const [dialog, setDialog] = useState<DialogTilstand | null>(null)
  const leggTilMeny = useId()
  const navnListe = useId()
  const verdiListe = useId()
  // Alle demografiene som finnes i prosjektet, også de deltakeren allerede har (de er avmerket).
  const navnIMenyen = [...new Set([...forslag.keys(), ...tagger.map((tg) => tg.navn)])].sort((a, b) => a.localeCompare(b, 'nb'))

  function lagre() {
    if (!dialog) return
    const navn = dialog.navn.trim()
    if (!navn || !dialog.verdi.trim()) return
    setDialog(null)
    onSett(navn, dialog.verdi.trim())
  }

  return (
    <>
      {tagger.map((tagg) => (
        <DemografiTagg key={tagg.navn} tagg={tagg} verdier={forslag.get(tagg.navn) ?? []} onVelg={(v) => onSett(tagg.navn, v)} onAnnen={() => setDialog({ navn: tagg.navn, verdi: tagg.verdi, nytt: false, navnLaast: true })} />
      ))}
      <Button type="button" variant="secondary" data-size="sm" className="gruppetagg" popovertarget={leggTilMeny} aria-haspopup="menu" aria-label={t.tagger.leggTilDemografi}>
        <PlusIcon aria-hidden="true" />
        {t.tagger.leggTil}
      </Button>
      <Dropdown id={leggTilMeny} placement="bottom-start" className="gruppemeny">
        <Dropdown.Heading>{t.tagger.velgDemografi}</Dropdown.Heading>
        <Dropdown.List>
          {navnIMenyen.map((navn) => {
            const paaDeltakeren = tagger.find((tg) => tg.navn === navn)
            return (
              <Dropdown.Item key={navn}>
                <Dropdown.Button
                  aria-current={Boolean(paaDeltakeren)}
                  onClick={() => {
                    lukkMeny(leggTilMeny)
                    setDialog({ navn, verdi: paaDeltakeren?.verdi ?? '', nytt: !paaDeltakeren, navnLaast: true })
                  }}
                >
                  {paaDeltakeren ? <CheckmarkIcon aria-hidden="true" /> : null}
                  {navn}
                </Dropdown.Button>
              </Dropdown.Item>
            )
          })}
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() => {
                lukkMeny(leggTilMeny)
                setDialog({ navn: '', verdi: '', nytt: true, navnLaast: false })
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t.tagger.nyDemografiValg}
            </Dropdown.Button>
          </Dropdown.Item>
        </Dropdown.List>
      </Dropdown>
      {dialog && (
        <Dialogvindu
          tittel={dialog.nytt ? (dialog.navnLaast ? t.tagger.leggTilVerdiTittel(dialog.navn) : t.tagger.nyTittel) : t.tagger.endreTittel(dialog.navn)}
          onLukk={() => setDialog(null)}
          handlinger={
            <>
              <Button type="button" variant="primary" disabled={!dialog.navn.trim() || !dialog.verdi.trim()} onClick={lagre}>
                {dialog.nytt ? t.tagger.opprett : t.tagger.lagre}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <div className="taggvelger__skjema">
            <Textfield
              label={t.tagger.navn}
              description={dialog.navnLaast ? t.tagger.navnLast : t.tagger.navnHjelp}
              value={dialog.navn}
              disabled={dialog.navnLaast}
              list={navnListe}
              onChange={(e) => setDialog({ ...dialog, navn: e.target.value })}
              autoFocus={!dialog.navnLaast}
            />
            <datalist id={navnListe}>
              {[...forslag.keys()].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <Textfield
              label={t.tagger.verdi}
              description={t.tagger.verdiHjelp}
              value={dialog.verdi}
              list={verdiListe}
              required
              onChange={(e) => setDialog({ ...dialog, verdi: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  lagre()
                }
              }}
              autoFocus={dialog.navnLaast}
            />
            <datalist id={verdiListe}>
              {(forslag.get(dialog.navn.trim()) ?? []).map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <p className="taggvelger__varsel">{t.tagger.sensitivtVarsel}</p>
          </div>
        </Dialogvindu>
      )}
    </>
  )
}

/** En demografi på deltakeren: taggen er knappen som åpner menyen (velg en annen verdi, ny verdi, fjern). */
function DemografiTagg({ tagg, verdier, onVelg, onAnnen }: { tagg: Tagg; verdier: string[]; onVelg: (verdi: string | null) => void; onAnnen: () => void }) {
  const menyId = useId()
  const alle = tagg.verdi && !verdier.includes(tagg.verdi) ? [...verdier, tagg.verdi] : verdier
  return (
    <>
      <Button type="button" variant="secondary" data-size="sm" className="gruppetagg gruppetagg--satt" popovertarget={menyId} aria-haspopup="menu" aria-label={t.tagger.endreTagg(taggTekst(tagg))}>
        <TagIcon aria-hidden="true" />
        {taggTekst(tagg)}
        <ChevronDownIcon aria-hidden="true" />
      </Button>
      <Dropdown id={menyId} placement="bottom-start" className="gruppemeny">
        <Dropdown.Heading>{tagg.navn}</Dropdown.Heading>
        <Dropdown.List>
          {alle.map((v) => (
            <Dropdown.Item key={v}>
              <Dropdown.Button
                aria-current={v === tagg.verdi}
                onClick={() => {
                  lukkMeny(menyId)
                  onVelg(v)
                }}
              >
                {v === tagg.verdi ? <CheckmarkIcon aria-hidden="true" /> : null}
                {v}
              </Dropdown.Button>
            </Dropdown.Item>
          ))}
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() => {
                lukkMeny(menyId)
                onAnnen()
              }}
            >
              <PencilIcon aria-hidden="true" />
              {t.tagger.redigerVerdi}
            </Dropdown.Button>
          </Dropdown.Item>
          <Dropdown.Item>
            <Dropdown.Button
              data-color="danger"
              aria-label={t.tagger.fjernTagg(taggTekst(tagg))}
              onClick={() => {
                lukkMeny(menyId)
                onVelg(null)
              }}
            >
              <TrashIcon aria-hidden="true" />
              {t.tagger.fjern}
            </Dropdown.Button>
          </Dropdown.Item>
        </Dropdown.List>
      </Dropdown>
    </>
  )
}
