// Medieavspiller med vanlige kontroller (spill/pause, spol, tidslinje, tid,
// volum, hastighet og fullskjerm) samlet i én kontrollinje som sitter
// sammen med selve videoen. Spoling og hastighet er altså en del av
// avspillerens egne kontroller, ikke et eget felt under.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button, Select, Tooltip } from '@digdir/designsystemet-react'
import { ChevronLeftDoubleIcon, ChevronRightDoubleIcon, ExpandIcon, PauseIcon, PlayIcon, ShrinkIcon, SpeakerIcon, SpeakerSlashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'

import { HASTIGHETER, SPOLE_SEKUNDER } from './medie-konstanter'

function formaterTid(sekunder: number): string {
  if (!Number.isFinite(sekunder)) return '0:00'
  const total = Math.max(0, Math.floor(sekunder))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

interface Props {
  type: 'video' | 'audio'
  src: string
  elementRef: RefObject<HTMLMediaElement | null>
  onTidOppdatert: (sekunder: number) => void
  feil?: boolean
}

export function Medieavspiller({ type, src, elementRef, onTidOppdatert, feil }: Props) {
  const beholderRef = useRef<HTMLDivElement>(null)
  const [spiller, setSpiller] = useState(false)
  const [tid, setTid] = useState(0)
  const [varighet, setVarighet] = useState(0)
  const [volum, setVolum] = useState(1)
  const [mutet, setMutet] = useState(false)
  const [hastighet, setHastighet] = useState(1)

  useEffect(() => {
    const el = elementRef.current
    if (!el) return
    const lesAlt = () => {
      setSpiller(!el.paused)
      setTid(el.currentTime)
      setVarighet(Number.isFinite(el.duration) ? el.duration : 0)
      setVolum(el.volume)
      setMutet(el.muted)
      setHastighet(el.playbackRate)
    }
    const hendelser = ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange', 'volumechange', 'ratechange', 'seeked'] as const
    for (const h of hendelser) el.addEventListener(h, lesAlt)
    lesAlt()
    return () => {
      for (const h of hendelser) el.removeEventListener(h, lesAlt)
    }
  }, [elementRef, src])

  // Mens opptaket spilles meldes tiden hver bildeoppdatering (timeupdate kommer bare noen få ganger i sekundet),
  // så ordet som sies lyser opp jevnt.
  useEffect(() => {
    if (!spiller) return
    let ramme = 0
    const lop = () => {
      const m = elementRef.current
      if (m) onTidOppdatert(m.currentTime)
      ramme = requestAnimationFrame(lop)
    }
    ramme = requestAnimationFrame(lop)
    return () => cancelAnimationFrame(ramme)
  }, [spiller, elementRef, onTidOppdatert])

  // Fullskjerm: avspilleren fyller alltid hele vinduet (Esc eller knappen avslutter), og i tillegg
  // ber vi nettleseren om ekte fullskjerm der det er tillatt. Slik virker det også i innebygde
  // visninger og nettlesere som avviser fullskjerm-funksjonen.
  const [utvidet, setUtvidet] = useState(false)

  useEffect(() => {
    const endret = () => {
      if (document.fullscreenElement !== beholderRef.current) setUtvidet(false)
    }
    document.addEventListener('fullscreenchange', endret)
    return () => document.removeEventListener('fullscreenchange', endret)
  }, [])

  useEffect(() => {
    if (!utvidet) return
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUtvidet(false)
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [utvidet])

  function el(): HTMLMediaElement | null {
    return elementRef.current
  }
  function spillPause() {
    const m = el()
    if (!m) return
    if (m.paused) void m.play()
    else m.pause()
  }
  function spol(delta: number) {
    const m = el()
    if (m) m.currentTime = Math.max(0, Math.min(m.duration || Infinity, m.currentTime + delta))
  }
  async function byttFullskjerm() {
    const b = beholderRef.current
    if (!b) return
    if (utvidet) {
      setUtvidet(false)
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
      return
    }
    setUtvidet(true)
    try {
      await b.requestFullscreen?.()
    } catch {
      // Ekte fullskjerm ble avvist; avspilleren fyller likevel vinduet.
    }
  }

  const felles = {
    src,
    preload: 'metadata' as const,
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => onTidOppdatert(e.currentTarget.currentTime),
  }

  return (
    <div ref={beholderRef} className={`medieavspiller medieavspiller--${type}${utvidet ? ' medieavspiller--vindu' : ''}`}>
      {type === 'video' ? (
        <video ref={elementRef as RefObject<HTMLVideoElement>} className="medieavspiller__video" onClick={spillPause} onDoubleClick={() => void byttFullskjerm()} {...felles}>
          <track kind="captions" />
        </video>
      ) : (
        <audio ref={elementRef as RefObject<HTMLAudioElement>} {...felles} />
      )}
      {feil && <p className="editor__medie-feil">{t.editor.medieFeil}</p>}

      <div className="medieavspiller__kontroller" role="group" aria-label={t.editor.mediekontroller}>
        <input
          type="range"
          className="medieavspiller__tidslinje"
          aria-label={t.editor.posisjon}
          min={0}
          max={varighet || 0}
          step={0.1}
          value={Math.min(tid, varighet || 0)}
          onChange={(e) => {
            const m = el()
            if (m) m.currentTime = Number(e.target.value)
          }}
        />
        <div className="medieavspiller__rad">
          <Tooltip content={t.editor.spolTilbake}>
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.spolTilbake} onClick={() => spol(-SPOLE_SEKUNDER)}>
              <ChevronLeftDoubleIcon aria-hidden="true" />
            </Button>
          </Tooltip>
          <Button type="button" icon variant="primary" data-size="sm" aria-label={spiller ? t.editor.pause : t.editor.spill} aria-pressed={spiller} onClick={spillPause}>
            {spiller ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
          </Button>
          <Tooltip content={t.editor.spolFrem}>
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.spolFrem} onClick={() => spol(SPOLE_SEKUNDER)}>
              <ChevronRightDoubleIcon aria-hidden="true" />
            </Button>
          </Tooltip>
          <span className="medieavspiller__tid" aria-label={t.editor.tidAvTotal(formaterTid(tid), formaterTid(varighet))}>
            {formaterTid(tid)} / {formaterTid(varighet)}
          </span>
          <span className="medieavspiller__mellomrom" />
          <Tooltip content={mutet ? t.editor.lydPa : t.editor.lydAv}>
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={mutet ? t.editor.lydPa : t.editor.lydAv} aria-pressed={mutet} onClick={() => { const m = el(); if (m) m.muted = !m.muted }}>
              {mutet || volum === 0 ? <SpeakerSlashIcon aria-hidden="true" /> : <SpeakerIcon aria-hidden="true" />}
            </Button>
          </Tooltip>
          <input
            type="range"
            className="medieavspiller__volum"
            aria-label={t.editor.volum}
            min={0}
            max={1}
            step={0.05}
            value={mutet ? 0 : volum}
            onChange={(e) => {
              const m = el()
              if (!m) return
              m.volume = Number(e.target.value)
              m.muted = false
            }}
          />
          <Select
            className="medieavspiller__hastighet"
            data-size="sm"
            aria-label={t.editor.hastighet}
            value={hastighet}
            onChange={(e) => {
              const m = el()
              if (m) m.playbackRate = Number(e.target.value)
            }}
          >
            {HASTIGHETER.map((h) => (
              <option key={h} value={h}>
                {h}x
              </option>
            ))}
          </Select>
          {type === 'video' && (
            <Tooltip content={utvidet ? t.editor.avsluttFullskjerm : t.editor.fullskjerm}>
              <Button type="button" icon variant="tertiary" data-size="sm" aria-label={utvidet ? t.editor.avsluttFullskjerm : t.editor.fullskjerm} onClick={() => void byttFullskjerm()}>
                {utvidet ? <ShrinkIcon aria-hidden="true" /> : <ExpandIcon aria-hidden="true" />}
              </Button>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  )
}
