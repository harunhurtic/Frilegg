// Gjør fremdriften jevn: modellen melder bare når en hel bit av lyden er ferdig, så mellom
// meldingene regnes det ut hvor langt den trolig har kommet, ut fra hvor fort tidligere
// biter gikk. Tallet stiger gradvis (30, 31, 32 …) og går aldri forbi slutten av gjeldende bit
// før biten faktisk er ferdig, og aldri bakover.

export class FremdriftsJevner {
  private ferdigeSamples = 0
  private bitFra = 0
  private bitTil = 0
  private bitStartMs: number | null = null
  private sekPerSampleMs: number
  private sist = 0
  private totalSamples: number

  /** @param forventetMsPerSample startverdi før noen biter er målt (ms regnetid per sample lyd). */
  constructor(totalSamples: number, forventetMsPerSample: number) {
    this.totalSamples = totalSamples
    this.sekPerSampleMs = Math.max(forventetMsPerSample, 1e-9)
  }

  /** Når en kjøring gjenopptas er alt før «samples» allerede ferdig. */
  hoppTil(samples: number): void {
    if (samples > this.ferdigeSamples && this.bitStartMs === null) {
      this.ferdigeSamples = samples
      this.sist = Math.max(this.sist, samples / this.totalSamples)
    }
  }

  startBit(fra: number, til: number, naMs: number): void {
    this.bitFra = fra
    this.bitTil = til
    this.bitStartMs = naMs
  }

  /** Biten er ferdig: lær hvor fort det gikk, så neste bit anslås bedre. */
  ferdigBit(naMs: number): void {
    if (this.bitStartMs !== null && this.bitTil > this.bitFra) {
      const msPerSample = (naMs - this.bitStartMs) / (this.bitTil - this.bitFra)
      if (msPerSample > 0) this.sekPerSampleMs = this.ferdigeSamples === 0 && this.bitFra === 0 ? msPerSample : this.sekPerSampleMs * 0.5 + msPerSample * 0.5
    }
    this.ferdigeSamples = this.bitTil
    this.bitStartMs = null
    this.sist = Math.max(this.sist, this.ferdigeSamples / this.totalSamples)
  }

  /** Andelen (0–1) ferdig akkurat nå. */
  andel(naMs: number): number {
    let samples = this.ferdigeSamples
    if (this.bitStartMs !== null) {
      const bitLengde = this.bitTil - this.bitFra
      const forventetMs = bitLengde * this.sekPerSampleMs
      const kommet = Math.min(0.97, (naMs - this.bitStartMs) / Math.max(forventetMs, 1))
      samples = this.bitFra + bitLengde * Math.max(0, kommet)
    }
    this.sist = Math.max(this.sist, Math.min(1, samples / this.totalSamples))
    return this.sist
  }
}
