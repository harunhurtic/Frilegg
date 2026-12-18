// Ikoner og merker for status på data (rå, korrekturlest, klar for analyse)
// og for hva dataene består av (video, lyd, transkripsjon eller manuelt skrevet).
import { createElement } from 'react'
import { Tag } from '@digdir/designsystemet-react'
import { PencilIcon, VideoplayerIcon, FileTextIcon, KeyboardIcon, WaveformIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import type { SesjonStatus, TranskripsjonKilde } from '../domain/types'
import { STATUSVALG } from './status-valg'

export function StatusTag({ status }: { status: SesjonStatus }) {
  const v = STATUSVALG.find((s) => s.verdi === status) ?? STATUSVALG[0]
  return (
    <Tag data-size="sm" data-color={v.farge}>
      {createElement(v.ikon, { 'aria-hidden': true })}
      {t.sesjoner.status[status]}
    </Tag>
  )
}

export type DataInnhold = 'manuelt' | 'tekstfil' | 'videoOgTekst' | 'lydOgTekst' | 'video' | 'lyd' | 'tekst' | 'slettetVideoOgTekst' | 'slettetLydOgTekst' | 'slettetVideo' | 'slettetLyd'

/** Hva dataene består av: opptak (video/lyd), transkripsjon, eller tekst skrevet inn for hånd. */
export function dataInnhold(kilde: TranskripsjonKilde, medieType: 'video' | 'lyd' | null, harTekst: boolean, medieSlettet = false): DataInnhold {
  if (!medieType) return kilde === 'skrevet' ? 'manuelt' : kilde === 'tekstfil' ? 'tekstfil' : 'tekst'
  // Opptaket er fjernet for å spare plass (teksten er beholdt).
  if (medieSlettet) return medieType === 'video' ? (harTekst ? 'slettetVideoOgTekst' : 'slettetVideo') : harTekst ? 'slettetLydOgTekst' : 'slettetLyd'
  if (!harTekst) return medieType
  return medieType === 'video' ? 'videoOgTekst' : 'lydOgTekst'
}

const INNHOLD_IKON: Record<DataInnhold, typeof PencilIcon> = {
  manuelt: KeyboardIcon,
  tekstfil: FileTextIcon,
  videoOgTekst: VideoplayerIcon,
  lydOgTekst: WaveformIcon,
  video: VideoplayerIcon,
  lyd: WaveformIcon,
  tekst: FileTextIcon,
  slettetVideoOgTekst: VideoplayerIcon,
  slettetLydOgTekst: WaveformIcon,
  slettetVideo: VideoplayerIcon,
  slettetLyd: WaveformIcon,
}

/** Viser hva dataene består av: «Video + transkripsjon», «Lyd», «Manuelt skrevet inn» osv. */
export function KildeTag({ kilde, medieType, harTekst, medieSlettet = false }: { kilde: TranskripsjonKilde; medieType: 'video' | 'lyd' | null; harTekst: boolean; medieSlettet?: boolean }) {
  const innhold = dataInnhold(kilde, medieType, harTekst, medieSlettet)
  return (
    <Tag data-size="sm" data-color="neutral" title={t.sesjoner.kildeHjelp[kilde]}>
      {createElement(INNHOLD_IKON[innhold], { 'aria-hidden': true })}
      {t.sesjoner.innhold[innhold]}
    </Tag>
  )
}
