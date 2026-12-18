// Fremdriften for transkribering av opptaket i et intervju: lastelinje med prosent,
// og feilmelding med «Prøv igjen». Vises i tekstområdet, under knappene.
import { useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { PauseIcon, PlayIcon, TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { deltTranskriberingsko, type KoJobb } from '../transkribering/ko'
import { BekreftFjernJobb } from '../transkribering/TranskriberingskoVisning'

function formaterTid(sekunder: number): string {
  const total = Math.max(0, Math.floor(sekunder))
  const t = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sek = total % 60
  return t > 0 ? `${t}:${String(m).padStart(2, '0')}:${String(sek).padStart(2, '0')}` : `${m}:${String(sek).padStart(2, '0')}`
}

export function TranskriberingStatus({ jobb }: { jobb: KoJobb }) {
  const [bekrefter, setBekrefter] = useState(false)
  if (jobb.status === 'feil') {
    return (
      <div className="transkriberingsstatus" role="alert">
        <Paragraph data-size="sm" className="importkandidat__advarsel">
          {t.transkribering.feilmelding(jobb.feilmelding ?? '')}
        </Paragraph>
        <div className="transkriberingsstatus__knapper">
          <Button type="button" variant="secondary" data-size="sm" onClick={() => deltTranskriberingsko.proverIgjen(jobb.id)}>
            {t.transkribering.proverIgjen}
          </Button>
          <Button type="button" variant="tertiary" data-color="danger" data-size="sm" onClick={() => deltTranskriberingsko.fjern(jobb.id)}>
            <TrashIcon aria-hidden="true" />
            {t.transkribering.fjernFraKo}
          </Button>
        </div>
      </div>
    )
  }
  const lasterModell = jobb.fase === 'laster-modell'
  const venter = jobb.status === 'ventende'
  const erPauset = venter && jobb.pauset
  // Under transkribering er fremdriften andelen av lyden som er ferdig (0–100 %); modellnedlasting vises med nedlastet andel.
  // En jobb som venter har ingenting ferdig ennå (eller det den hadde før en pause).
  const andel = jobb.status === 'transkriberer' && jobb.fremdrift != null ? jobb.fremdrift : venter ? (jobb.fremdrift ?? 0) : null
  const prosent = jobb.status === 'transkriberer' && andel !== null && andel < 1 ? ` ${Math.round(andel * 100)} %` : ''
  return (
    <div className="transkriberingsstatus" role="status">
      <progress className="transkribering__fremdrift" value={andel ?? undefined} max={1} aria-label={t.editor.transkriberer} />
      <Paragraph data-size="sm">
        {venter ? (erPauset ? t.transkribering.koPauset : t.transkribering.koLagtTil) : lasterModell ? t.editor.lasterModell : t.editor.transkriberer}
        {prosent}
      </Paragraph>
      {andel !== null && !lasterModell && jobb.varighetSekunder > 0 ? (
        <Paragraph data-size="sm" className="transkriberingsstatus__del">
          {t.transkribering.tidAvOpptak(formaterTid(andel * jobb.varighetSekunder), formaterTid(jobb.varighetSekunder))}
        </Paragraph>
      ) : null}
      <div className="transkriberingsstatus__knapper">
        {/* Bare jobben som går kan pauses; en som venter har ikke begynt, og en pauset kan fortsettes. */}
        {jobb.status === 'transkriberer' && (
          <Button type="button" variant="secondary" data-size="sm" onClick={() => deltTranskriberingsko.pauseJobb(jobb.id)}>
            <PauseIcon aria-hidden="true" />
            {t.transkribering.koJobbPause}
          </Button>
        )}
        {erPauset && (
          <Button type="button" variant="secondary" data-size="sm" onClick={() => deltTranskriberingsko.fortsettJobb(jobb.id)}>
            <PlayIcon aria-hidden="true" />
            {t.transkribering.koJobbFortsett}
          </Button>
        )}
        <Button type="button" variant="tertiary" data-size="sm" data-color="danger" onClick={() => setBekrefter(true)}>
          {t.transkribering.avbrytTranskribering}
        </Button>
      </div>
      {bekrefter && (
        <BekreftFjernJobb
          jobb={jobb}
          onBekreft={() => {
            setBekrefter(false)
            deltTranskriberingsko.fjern(jobb.id)
          }}
          onAvbryt={() => setBekrefter(false)}
        />
      )}
    </div>
  )
}
