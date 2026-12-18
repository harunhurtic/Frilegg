import type { TolketOrd, TolketTranskripsjon, TolketYtring } from './typer'
import { TolkingsFeil } from './typer'

// Det finnes ingen bransjestandard for json-transkripsjoner med ordtidskoder.
// Denne tolkeren godtar enten en ren liste av segmenter, eller et objekt med
// et «segments»-felt (slik Whisper/WhisperX/faster-whisper og lignende
// verktøy eksporterer), og aksepterer både engelske og norske feltnavn.
interface RaOrd {
  word?: string
  ord?: string
  text?: string
  start?: number
  end?: number
  slutt?: number
  confidence?: number
  probability?: number
  sikkerhet?: number
}

interface RaSegment {
  speaker?: string
  taler?: string
  start?: number
  from?: number
  end?: number
  to?: number
  slutt?: number
  text?: string
  tekst?: string
  words?: RaOrd[]
  ord?: RaOrd[]
}

function tilTall(verdi: number | undefined, feltnavn: string): number {
  if (typeof verdi !== 'number' || Number.isNaN(verdi)) {
    throw new TolkingsFeil(`Mangler eller ugyldig felt «${feltnavn}» i json-segment.`)
  }
  return verdi
}

function tolkOrd(rao: RaOrd): TolketOrd {
  return {
    ord: rao.word ?? rao.ord ?? rao.text ?? '',
    start: tilTall(rao.start, 'ord.start'),
    slutt: tilTall(rao.end ?? rao.slutt, 'ord.end/slutt'),
    sikkerhet: rao.confidence ?? rao.probability ?? rao.sikkerhet ?? 1,
  }
}

export function tolkJson(innhold: string): TolketTranskripsjon {
  let data: unknown
  try {
    data = JSON.parse(innhold)
  } catch {
    throw new TolkingsFeil('Filen er ikke gyldig JSON.')
  }

  const segmenter: RaSegment[] = Array.isArray(data)
    ? (data as RaSegment[])
    : ((data as { segments?: RaSegment[] })?.segments ?? [])

  if (segmenter.length === 0) {
    throw new TolkingsFeil(
      'Fant ingen segmenter. Forventet enten en liste av segmenter, eller et objekt med et «segments»-felt.',
    )
  }

  const talerSett = new Set<string>()
  const ytringer: TolketYtring[] = segmenter.map((s) => {
    const taler = s.speaker ?? s.taler ?? null
    if (taler) talerSett.add(taler)
    const rawOrd = s.words ?? s.ord
    return {
      taler,
      start: tilTall(s.start ?? s.from, 'start/from'),
      slutt: tilTall(s.end ?? s.to ?? s.slutt, 'end/to/slutt'),
      tekst: (s.text ?? s.tekst ?? '').trim(),
      ord: rawOrd ? rawOrd.map(tolkOrd) : null,
    }
  })

  return {
    talere: [...talerSett],
    ytringer,
    advarsler: [],
    harTidskoder: true,
  }
}
