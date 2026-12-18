// Strømmende zip-skriving/lesing for prosjektarkivet.
// Bruker fflates lavnivå streaming-API (Zip/Unzip) i stedet for
// zipSync/unzipSync, slik at mediefiler leses og skrives i biter i stedet
// for å måtte holdes i sin helhet i minnet samtidig — avgjørende for
// filer over 4 GB. Kun verifisert i liten skala.
import { strToU8, Zip, ZipDeflate, ZipPassThrough, Unzip, UnzipInflate, UnzipPassThrough } from 'fflate'

export interface ZipSkrivMaal {
  skriv(del: Uint8Array): void | Promise<void>
  lukk(): void | Promise<void>
}

/** Samler hele zip-en i minnet og returnerer den som én Blob — brukes når File System Access API ikke er tilgjengelig. */
export function nyBlobMaal(): { maal: ZipSkrivMaal; hentBlob: () => Blob } {
  const deler: Uint8Array[] = []
  return {
    maal: {
      skriv(del) {
        deler.push(del)
      },
      lukk() {},
    },
    hentBlob: () => new Blob(deler as BlobPart[], { type: 'application/zip' }),
  }
}

/** Skriver zip-en direkte til disk via et filhåndtak fra showSaveFilePicker — unngår å holde hele filen i minnet. */
export function nyFilsystemMaal(skrivbar: FileSystemWritableFileStream): ZipSkrivMaal {
  return {
    skriv: (del) => skrivbar.write(del as unknown as BufferSource),
    lukk: () => skrivbar.close(),
  }
}

export class ProsjektZipSkriver {
  private zip: Zip
  private maal: ZipSkrivMaal
  private ventendeSkriving = Promise.resolve()
  private ferdig: Promise<void>
  private feil: Error | null = null

  constructor(maal: ZipSkrivMaal) {
    this.maal = maal
    let markerFerdig!: () => void
    this.ferdig = new Promise((resolve) => {
      markerFerdig = resolve
    })
    this.zip = new Zip((feil, del, siste) => {
      if (feil) {
        this.feil = feil
        return
      }
      this.ventendeSkriving = this.ventendeSkriving.then(() => maal.skriv(del))
      if (siste) markerFerdig()
    })
  }

  private sjekkFeil(): void {
    if (this.feil) throw this.feil
  }

  /** Legger til en tekstfil (komprimert — brukes for manifest, data-json, LESMEG osv.). */
  leggTilTekst(sti: string, tekst: string): void {
    this.sjekkFeil()
    const entry = new ZipDeflate(sti)
    this.zip.add(entry)
    entry.push(strToU8(tekst), true)
    this.sjekkFeil()
  }

  /** Legger til en binærfil som én samlet buffer (brukes for kodebok.xlsx og genererte docx-filer, som uansett må bygges i minnet først). */
  leggTilBinaer(sti: string, data: Uint8Array): void {
    this.sjekkFeil()
    const entry = new ZipDeflate(sti)
    this.zip.add(entry)
    entry.push(data, true)
    this.sjekkFeil()
  }

  /**
   * Legger til en fil fra en Blob (mediefiler), ulagret («stored», ikke
   * komprimert, for fart med video), lest i biter fra
   * `blob.stream()` i stedet for i sin helhet.
   */
  async leggTilBlobStrom(sti: string, blob: Blob): Promise<void> {
    this.sjekkFeil()
    const entry = new ZipPassThrough(sti)
    this.zip.add(entry)
    if (typeof blob.stream !== 'function') {
      // Eldre/begrenset Blob-implementasjon uten .stream() (f.eks. i
      // testmiljøet): faller tilbake til å lese hele filen i ett steg.
      entry.push(new Uint8Array(await blob.arrayBuffer()), true)
      this.sjekkFeil()
      return
    }
    const leser = blob.stream().getReader()
    let forrige: Uint8Array | null = null
    for (;;) {
      const { done, value } = await leser.read()
      if (done) break
      if (forrige) entry.push(forrige, false)
      forrige = value
      this.sjekkFeil()
    }
    entry.push(forrige ?? new Uint8Array(0), true)
    this.sjekkFeil()
  }

  async avslutt(): Promise<void> {
    this.zip.end()
    await this.ferdig
    this.sjekkFeil()
    await this.ventendeSkriving
    await this.maal.lukk()
  }
}

export interface ZipLestFil {
  sti: string
  /** Hele filinnholdet samlet — brukes kun for små filer (manifest, data-json). */
  data(): Promise<Uint8Array>
  /** Strømmer filinnholdet i biter — brukes for mediefiler som skrives rett til OPFS. */
  strom(skriv: (del: Uint8Array) => void | Promise<void>): Promise<void>
}

/**
 * Leser en zip-fil strømmende fra en Blob (den valgte fil-inputen), og
 * kaller `behandleFil` for hver oppføring i den rekkefølgen den ble skrevet
 * (prosjekt-eksporten skriver alltid manifest.json og data/*.json før
 * mediefilene, slik at importøren kan stole på denne rekkefølgen).
 */
export async function lesZipStrom(blob: Blob, behandleFil: (fil: ZipLestFil) => Promise<void>): Promise<void> {
  let feil: Error | null = null
  const alleFilbehandlinger: Promise<void>[] = []

  const unzip = new Unzip((fil) => {
    const biter: Uint8Array[] = []
    let skrivekjede = Promise.resolve()
    let strommottaker: ((del: Uint8Array) => void | Promise<void>) | null = null
    let strommingFerdig: (() => void) | null = null
    const strommingFerdigLovnad = new Promise<void>((resolve) => {
      strommingFerdig = resolve
    })

    fil.ondata = (feilData, del, siste) => {
      if (feilData) {
        feil = feilData
        return
      }
      if (strommottaker) {
        skrivekjede = skrivekjede.then(() => strommottaker!(del))
      } else {
        biter.push(del)
      }
      if (siste) strommingFerdig?.()
    }

    const lestFil: ZipLestFil = {
      sti: fil.name,
      async data() {
        await strommingFerdigLovnad
        const total = biter.reduce((sum, b) => sum + b.length, 0)
        const ut = new Uint8Array(total)
        let offset = 0
        for (const bit of biter) {
          ut.set(bit, offset)
          offset += bit.length
        }
        return ut
      },
      async strom(skriv) {
        // Tøm det som eventuelt kom inn før konsumenten rakk å bli klar
        // (f.eks. mens den ventet på å opprette et filhåndtak i OPFS), slik
        // at rekkefølgen blir riktig uansett nøyaktig timing.
        while (biter.length > 0) await skriv(biter.shift()!)
        strommottaker = skriv
        await strommingFerdigLovnad
        await skrivekjede
      },
    }

    alleFilbehandlinger.push(behandleFil(lestFil))
    fil.start()
  })
  unzip.register(UnzipInflate)
  unzip.register(UnzipPassThrough)

  if (typeof blob.stream !== 'function') {
    // Eldre/begrenset Blob-implementasjon uten .stream() (f.eks. i testmiljøet).
    unzip.push(new Uint8Array(await blob.arrayBuffer()), true)
  } else {
    const leser = blob.stream().getReader()
    for (;;) {
      const { done, value } = await leser.read()
      if (done) break
      unzip.push(value, false)
      if (feil) throw feil as Error
    }
    unzip.push(new Uint8Array(0), true)
  }
  await Promise.all(alleFilbehandlinger)
  if (feil) throw feil as Error
}
