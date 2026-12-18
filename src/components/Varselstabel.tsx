// Tegner varslene (se varsler.ts) som en liste nederst til høyre, i toppsjiktet så de også ligger over dialoger.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { Button } from '@digdir/designsystemet-react'
import { XMarkIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { abonnerPaaVarsler, hentVarsler, lukkVarsel, VISNINGSTID_MS, type Varsel } from './varsler'
import { useNedtelling } from './useNedtelling'

export function Varselstabel() {
  const varsler = useSyncExternalStore(abonnerPaaVarsler, hentVarsler, hentVarsler)
  const boks = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = boks.current
    if (!el) return
    if (varsler.length > 0 && !el.matches(':popover-open')) el.showPopover()
    else if (varsler.length === 0 && el.matches(':popover-open')) el.hidePopover()
  }, [varsler])

  return (
    <div ref={boks} popover="manual" className="transkriberingsvarsel" aria-live="polite">
      {varsler.map((v) => (
        <VarselRad key={v.id} v={v} />
      ))}
    </div>
  )
}

function VarselRad({ v }: { v: Varsel }) {
  const lukk = useCallback(() => lukkVarsel(v.id), [v.id])
  const { hendelser, stolpestil } = useNedtelling(v.varighetMs ?? VISNINGSTID_MS, lukk)
  return (
    <div className={`transkriberingsvarsel__rad${v.feil ? ' transkriberingsvarsel__rad--feil' : ''}`} role="status" {...hendelser}>
      <div className="transkriberingsvarsel__tekst">
        <strong>{v.tittel}</strong>
        <span>{v.tekst}</span>
      </div>
      <Button type="button" icon variant="tertiary" data-size="sm" className="transkriberingsvarsel__lukk" aria-label={t.transkribering.varselLukk} onClick={lukk}>
        <XMarkIcon aria-hidden="true" />
      </Button>
      <div className="toastbar" style={stolpestil} aria-hidden="true" />
      {(v.handlinger ?? (v.handling ? [v.handling] : [])).length > 0 && (
        <div className="transkriberingsvarsel__knapper">
          {(v.handlinger ?? (v.handling ? [v.handling] : [])).map((h, i) => (
            <Button
              key={h.tekst}
              type="button"
              variant={i === 0 ? 'primary' : 'secondary'}
              data-size="sm"
              onClick={() => {
                h.utfor()
                lukk()
              }}
            >
              {h.tekst}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
