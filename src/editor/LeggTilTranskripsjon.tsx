// For et intervju uten tekst (typisk en video som ble lastet opp uten
// transkripsjon): last opp en ferdig transkripsjon (.vtt, .srt, .docx, .json,
// .txt) og legg den til i intervjuet. Trenger ingen transkriberingsmodell.
import { useRef, useState } from 'react'
import { Button, Paragraph } from '@digdir/designsystemet-react'
import { CheckmarkIcon, UploadIcon, WaveformIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { TranskriberingStatus } from './TranskriberingStatus'
import type { KoJobb } from '../transkribering/ko'
import { hentKommandoBehandler } from '../core/commands'
import { byggLeggTilTranskripsjonKommando } from '../core/sesjon-kommandoer'
import { tolkTranskripsjonsfil } from '../import/tolk'
import type { TolketTranskripsjon } from '../import/typer'

interface Props {
  prosjektId: string
  transkripsjonId: string
  onFerdig: () => void
  /** Finnes når intervjuet har et opptak som kan transkriberes lokalt. */
  onTranskriber?: () => void
  /** Pågående eller mislykket transkribering av opptaket. */
  jobb?: KoJobb
}

export function LeggTilTranskripsjon({ prosjektId, transkripsjonId, onFerdig, onTranskriber, jobb }: Props) {
  const filInput = useRef<HTMLInputElement>(null)
  const [fil, setFil] = useState<string | null>(null)
  const [tolket, setTolket] = useState<TolketTranskripsjon | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  async function velg(f: File) {
    setFeil(null)
    setFil(f.name)
    try {
      setTolket(await tolkTranskripsjonsfil(f.name, f))
    } catch (e) {
      setTolket(null)
      setFeil(e instanceof Error ? e.message : String(e))
    }
  }

  async function leggTil() {
    if (!tolket) return
    await hentKommandoBehandler().utfor(byggLeggTilTranskripsjonKommando(prosjektId, transkripsjonId, tolket))
    onFerdig()
  }

  return (
    <div className="legg-til-transkripsjon">
      <Paragraph>{t.editor.ingenTekstEnna}</Paragraph>
      <Paragraph data-size="sm">{t.editor.ingenTekstHjelp}</Paragraph>
      <div className="legg-til-transkripsjon__knapper">
        <Button type="button" variant="secondary" onClick={() => filInput.current?.click()}>
          <UploadIcon aria-hidden="true" />
          {t.editor.lastOppTranskripsjon}
        </Button>
        {onTranskriber && (
          <Button type="button" variant="secondary" data-color="brand2" disabled={Boolean(jobb && jobb.status !== 'feil')} onClick={onTranskriber}>
            <WaveformIcon aria-hidden="true" />
            {t.editor.transkriberFraOpptak}
          </Button>
        )}
        <input
          ref={filInput}
          type="file"
          hidden
          accept=".vtt,.srt,.docx,.json,.txt"
          aria-label={t.editor.lastOppTranskripsjon}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void velg(f)
            e.target.value = ''
          }}
        />
        {tolket && (
          <Button type="button" variant="primary" onClick={() => void leggTil()}>
            <CheckmarkIcon aria-hidden="true" />
            {t.editor.leggTilUtsagn(tolket.ytringer.length)}
          </Button>
        )}
      </div>
      {jobb && <TranskriberingStatus jobb={jobb} />}
      {fil && tolket && <Paragraph data-size="sm" role="status">{t.editor.fantIFil(fil, tolket.ytringer.length)}</Paragraph>}
      {feil && <Paragraph role="alert" data-size="sm" className="importkandidat__advarsel">{t.importer.feilVedTolking}: {feil}</Paragraph>}
    </div>
  )
}
