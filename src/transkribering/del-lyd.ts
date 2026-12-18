// Deler lyden i biter på stille steder, slik at transkriberingen kan gå bit for bit
// og vise hvor langt den har kommet (Whisper gir ingen fremdrift midt i en bit).
// Bitene er ca. «malSekunder» lange, og hvert kutt legges der det er stillest i et
// lite vindu rundt målet, så ingen ord kuttes midt i.

export const SAMPLERATE = 16000

/** Gjennomsnittlig styrke per 0,1 sekund. */
function styrkePerRamme(lyd: Float32Array, rammeLengde: number): number[] {
  const ut: number[] = []
  for (let start = 0; start < lyd.length; start += rammeLengde) {
    const slutt = Math.min(lyd.length, start + rammeLengde)
    let sum = 0
    for (let i = start; i < slutt; i++) sum += Math.abs(lyd[i])
    ut.push(sum / Math.max(1, slutt - start))
  }
  return ut
}

/**
 * Grensene mellom bitene, som indekser i lyden: [0, kutt1, kutt2, …, lyd.length].
 * En for kort rest på slutten slås sammen med forrige bit.
 */
export function delOppLyd(lyd: Float32Array, malSekunder = 40, vinduSekunder = 8, samplerate = SAMPLERATE): number[] {
  const mal = Math.round(malSekunder * samplerate)
  if (lyd.length <= mal * 1.5) return [0, lyd.length]
  const ramme = Math.round(0.1 * samplerate)
  const styrke = styrkePerRamme(lyd, ramme)
  const halvtVindu = Math.round((vinduSekunder / 2) * samplerate)
  const minstRest = Math.round(5 * samplerate)
  const grenser = [0]
  for (let maal = mal; maal < lyd.length - minstRest; maal += mal) {
    const fra = Math.max(grenser[grenser.length - 1] + ramme, maal - halvtVindu)
    const til = Math.min(lyd.length - minstRest, maal + halvtVindu)
    if (til <= fra) continue
    let beste = fra
    let besteStyrke = Infinity
    for (let r = Math.floor(fra / ramme); r * ramme <= til && r < styrke.length; r++) {
      if (styrke[r] < besteStyrke) {
        besteStyrke = styrke[r]
        beste = r * ramme
      }
    }
    grenser.push(beste)
    // Neste mål regnes fra kuttet.
    maal = beste
  }
  grenser.push(lyd.length)
  return grenser
}
