// Velger for status på et tema: en knapp som viser valgt status og en meny der hver status har sitt ikon (initielt har stiplet merke i stedet).
import { useId } from 'react'
import { Button, Dropdown, Field, Label } from '@digdir/designsystemet-react'
import { ChevronDownIcon } from '@navikt/aksel-icons'
import type { TemaStatus } from '../domain/types'
import { t } from '../i18n'
import { STATUSIKON } from './status-ikon'

export const STATUSER: TemaStatus[] = ['initielt', 'under_revisjon', 'endelig', 'forkastet']

/** Ikonet til en status; initielt har ikke ikon, men et lite stiplet merke som rammen rundt temaet. */
export function StatusMarkor({ status }: { status: TemaStatus }) {
  const Ikon = STATUSIKON[status]
  if (!Ikon) return <span className="statusvelger__stiplet" aria-hidden="true" />
  return <Ikon aria-hidden="true" />
}

interface Props {
  verdi: TemaStatus
  onEndre: (status: TemaStatus) => void
  liten?: boolean
}

export function StatusVelger({ verdi, onEndre, liten }: Props) {
  const menyId = useId()
  const lukk = () => document.getElementById(menyId)?.hidePopover?.()
  return (
    <Field>
      <Label>{t.editor.status}</Label>
      <Button type="button" variant="secondary" data-size={liten ? 'sm' : undefined} className="statusvelger__knapp" popovertarget={menyId} aria-label={`${t.editor.status}: ${t.koding.temaStatus[verdi]}`}>
        <span className="statusvelger__valgt">
          <StatusMarkor status={verdi} />
          {t.koding.temaStatus[verdi]}
        </span>
        <ChevronDownIcon aria-hidden="true" />
      </Button>
      <Dropdown id={menyId} placement="bottom-start">
        <Dropdown.List>
          {STATUSER.map((s) => (
            <Dropdown.Item key={s}>
              <Dropdown.Button
                aria-current={s === verdi ? 'true' : undefined}
                onClick={() => {
                  lukk()
                  if (s !== verdi) onEndre(s)
                }}
              >
                <StatusMarkor status={s} />
                {t.koding.temaStatus[s]}
              </Dropdown.Button>
            </Dropdown.Item>
          ))}
        </Dropdown.List>
      </Dropdown>
    </Field>
  )
}
