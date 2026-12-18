// Fremhev et kodet sitat (segment) med ett trykk eller ved å dra det: det blir et sitat i
// biblioteket, stjernemerkes, og knyttes til temaene kodene i det hører til.
import { hentKommandoBehandler } from '../core/commands'
import { byggFremhevSegmentKommando, byggSettStjernemerkeKommando } from '../core/sitat-kommandoer'
import { hentForsteDeltakerForSesjon } from '../data/deltaker-repo'
import { hentKoder } from '../data/kode-repo'
import { hentSitatForSegment, hentTemaIderForSitat } from '../data/sitat-repo'

interface SegmentInfo {
  id: string
  tekstutdrag: string
  koder: { id: string }[]
}

/** Fremhever sitatet. Returnerer false om det ikke gikk (f.eks. fant ingen deltaker). */
export async function fremhevSegment(prosjektId: string, sesjonId: string, segment: SegmentInfo): Promise<boolean> {
  const eksisterende = await hentSitatForSegment(segment.id)
  if (eksisterende?.stjernemerket) return true
  const deltaker = eksisterende ? undefined : await hentForsteDeltakerForSesjon(sesjonId)
  if (!eksisterende && !deltaker) return false
  const koder = await hentKoder(prosjektId)
  const temaer = new Set(segment.koder.map((k) => koder.find((x) => x.id === k.id)?.temaId).filter((id): id is string => Boolean(id)))
  const alleredeKnyttet = new Set(eksisterende ? await hentTemaIderForSitat(eksisterende.id) : [])
  await hentKommandoBehandler().utfor(
    byggFremhevSegmentKommando({
      prosjektId,
      segmentId: segment.id,
      deltakerId: eksisterende?.deltakerId ?? deltaker!.id,
      tekst: segment.tekstutdrag,
      eksisterende,
      nyeTemaIder: [...temaer].filter((id) => !alleredeKnyttet.has(id)),
    }),
  )
  return true
}

export async function fjernFremheving(prosjektId: string, segmentId: string): Promise<void> {
  const sitat = await hentSitatForSegment(segmentId)
  if (sitat?.stjernemerket) await hentKommandoBehandler().utfor(byggSettStjernemerkeKommando(prosjektId, sitat, false))
}

/** Hvilke segmenter som er fremhevet i prosjektet (alle sitater som er stjernemerket). */
export { hentFremhevedeSegmentIder } from '../data/sitat-repo'
