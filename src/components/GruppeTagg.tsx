// Gruppen en deltaker hører til, vist som en tag ved siden av status. Uten gruppe er det en knapp
// («Legg til gruppe»); med gruppe er taggen selv knappen som åpner menyen (bytt, fjern, ny gruppe).
import { useId, useState } from 'react'
import { Button, Dropdown, Textfield } from '@digdir/designsystemet-react'
import { CheckmarkIcon, ChevronDownIcon, PlusIcon, TagIcon, TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from './Dialogvindu'

interface Props {
  gruppe: string | null
  grupper: string[]
  onVelg: (gruppe: string | null) => void
}

export function GruppeTagg({ gruppe, grupper, onVelg }: Props) {
  const menyId = useId()
  const [nyApen, setNyApen] = useState(false)
  const [navn, setNavn] = useState('')
  const alle = gruppe && !grupper.includes(gruppe) ? [...grupper, gruppe] : grupper

  function lukkMeny() {
    ;(document.getElementById(menyId) as (HTMLElement & { hidePopover?: () => void }) | null)?.hidePopover?.()
  }

  function velg(g: string | null) {
    lukkMeny()
    onVelg(g)
  }

  function lagre() {
    const rent = navn.trim()
    if (!rent) return
    setNyApen(false)
    setNavn('')
    lukkMeny()
    onVelg(rent)
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        data-size="sm"
        className={`gruppetagg${gruppe ? ' gruppetagg--satt' : ''}`}
        popovertarget={menyId}
        aria-haspopup="menu"
        aria-label={gruppe ? t.grupper.endreGruppe(gruppe) : t.grupper.leggTilGruppe}
      >
        {gruppe ? <TagIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        {gruppe ?? t.tagger.leggTil}
        {gruppe && <ChevronDownIcon aria-hidden="true" />}
      </Button>
      <Dropdown id={menyId} placement="bottom-start" className="gruppemeny">
        <Dropdown.Heading>{t.grupper.velgGruppe}</Dropdown.Heading>
        <Dropdown.List>
          {alle.map((g) => (
            <Dropdown.Item key={g}>
              <Dropdown.Button onClick={() => velg(g)} aria-current={g === gruppe}>
                {g === gruppe ? <CheckmarkIcon aria-hidden="true" /> : null}
                {g}
              </Dropdown.Button>
            </Dropdown.Item>
          ))}
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() => {
                lukkMeny()
                setNyApen(true)
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t.grupper.nyGruppeValg}
            </Dropdown.Button>
          </Dropdown.Item>
          {gruppe && (
            <Dropdown.Item>
              <Dropdown.Button data-color="danger" onClick={() => velg(null)}>
                <TrashIcon aria-hidden="true" />
                {t.grupper.fjernFraGruppe}
              </Dropdown.Button>
            </Dropdown.Item>
          )}
        </Dropdown.List>
      </Dropdown>
      {nyApen && (
        <Dialogvindu
          tittel={t.grupper.nyGruppe}
          onLukk={() => setNyApen(false)}
          handlinger={
            <>
              <Button type="button" variant="primary" disabled={!navn.trim()} onClick={lagre}>
                <PlusIcon aria-hidden="true" />
                {t.grupper.opprett}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setNyApen(false)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <Textfield
            label={t.grupper.navnPaGruppe}
            description={t.grupper.hjelp}
            value={navn}
            onChange={(e) => setNavn(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                lagre()
              }
            }}
            autoFocus
          />
        </Dialogvindu>
      )}
    </>
  )
}
