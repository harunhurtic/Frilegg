// «Legg til data»: ett tydelig sted for alt som setter inn nytt materiale.
// Menyen bygger på Designsystemet sin Dropdown (Popover API).
import { useId } from 'react'
import { Button, Dropdown } from '@digdir/designsystemet-react'
import { PlusIcon, UploadIcon, NotePencilIcon, ChevronDownIcon } from '@navikt/aksel-icons'
import { t } from '../../i18n'

interface Props {
  onLastOpp: () => void
  onSkrivTekst: () => void
  variant?: 'primary' | 'secondary'
}

export function LeggTilDataMeny({ onLastOpp, onSkrivTekst, variant = 'primary' }: Props) {
  const id = useId()
  const lukk = () => document.getElementById(id)?.hidePopover?.()
  return (
    <>
      <Button type="button" variant={variant} popovertarget={id}>
        <PlusIcon aria-hidden="true" />
        {t.intervjuer.leggTilData}
        <ChevronDownIcon aria-hidden="true" />
      </Button>
      <Dropdown id={id} placement="bottom-start">
        <Dropdown.List>
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() => {
                lukk()
                onLastOpp()
              }}
            >
              <UploadIcon aria-hidden="true" />
              <span className="datameny__tekst">
                <strong>{t.intervjuer.menyLastOpp}</strong>
                <small>{t.intervjuer.menyLastOppHjelp}</small>
              </span>
            </Dropdown.Button>
          </Dropdown.Item>
          <Dropdown.Item>
            <Dropdown.Button
              onClick={() => {
                lukk()
                onSkrivTekst()
              }}
            >
              <NotePencilIcon aria-hidden="true" />
              <span className="datameny__tekst">
                <strong>{t.intervjuer.menySkrivTekst}</strong>
                <small>{t.intervjuer.menySkrivTekstHjelp}</small>
              </span>
            </Dropdown.Button>
          </Dropdown.Item>
        </Dropdown.List>
      </Dropdown>
    </>
  )
}
