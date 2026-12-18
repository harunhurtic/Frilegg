// Kommandoer for transkripsjonseditoren: all redigering av
// ytringer og sesjonsstatus går via angrebare kommandoer, slik at korrektur
// kan reverseres.
import type { Setning } from '../data/db-client'
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { SesjonStatus, Ytring } from '../domain/types'
import { slaSammenYtringer, splittYtring } from '../editor/ytring-operasjoner'
import { avstemOrd, ordIKTekst } from '../editor/ord-avstemming'

/** Ordene med tid etter en tekstretting (eller null når utsagnet ikke har ordtider). */
export function nyeOrdTidskoder(ytring: Ytring, nyTekst: string): Ytring['ordTidskoder'] {
  return ytring.ordTidskoder && ytring.ordTidskoder.length > 0 ? avstemOrd(ytring.ordTidskoder, nyTekst) : ytring.ordTidskoder
}

const tilJson = (ord: Ytring['ordTidskoder']) => (ord ? JSON.stringify(ord) : null)

export function byggOppdaterYtringTekstKommando(
  prosjektId: string,
  ytring: Ytring,
  nyTekst: string,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Rett ytring',
    prosjektId,
    gjor: () => [
      { sql: 'UPDATE ytring SET tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?', parametre: [nyTekst, tilJson(nyeOrdTidskoder(ytring, nyTekst)), na, ytring.id] },
    ],
    angre: () => [
      { sql: 'UPDATE ytring SET tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?', parametre: [ytring.tekst, tilJson(ytring.ordTidskoder), ytring.endret, ytring.id] },
    ],
  }
}

export function byggOppdaterYtringTidKommando(
  prosjektId: string,
  ytring: Ytring,
  nyStart: number,
  nySlutt: number,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Juster tidskode',
    prosjektId,
    gjor: () => [
      {
        sql: 'UPDATE ytring SET start_sekund = ?, slutt_sekund = ?, endret = ? WHERE id = ?',
        parametre: [nyStart, nySlutt, na, ytring.id],
      },
    ],
    angre: () => [
      {
        sql: 'UPDATE ytring SET start_sekund = ?, slutt_sekund = ?, endret = ? WHERE id = ?',
        parametre: [ytring.startSekund, ytring.sluttSekund, ytring.endret, ytring.id],
      },
    ],
  }
}

/** Grensene et tidspunkt for dette utsagnet må holde seg innenfor: mellom nabo-utsagnene som har fått tidspunkt. */
export function tidsgrenserForYtring(ytringer: Ytring[], ytringId: string): { min: number; max: number | null } {
  const indeks = ytringer.findIndex((y) => y.id === ytringId)
  let min = 0
  for (let i = indeks - 1; i >= 0; i--) {
    if (ytringer[i].tidSatt) {
      min = ytringer[i].startSekund
      break
    }
  }
  let max: number | null = null
  for (let i = indeks + 1; i < ytringer.length; i++) {
    if (ytringer[i].tidSatt) {
      max = ytringer[i].startSekund
      break
    }
  }
  return { min, max }
}

/**
 * Setter tidspunktet for ett utsagn (for tekst uten tidskoder, eller for å rette et tidspunkt). Utsagnene uten tidspunkt får jevnt
 * fordelte plassholdere mellom utsagnene som har det, så rekkefølgen i teksten beholdes. Kodede utdrag følger med.
 */
export function byggSettYtringTidKommando(prosjektId: string, ytringer: Ytring[], ytringId: string, nyStart: number): Kommando {
  const na = naTidsstempel()
  const nye = ytringer.map((y) => ({ ...y }))
  const mal = nye.find((y) => y.id === ytringId)
  if (!mal) throw new Error('Fant ikke utsagnet')
  mal.startSekund = nyStart
  mal.tidSatt = true
  const orddel = mal.tekst.split(/\s+/).filter(Boolean).length
  mal.sluttSekund = nyStart + Math.max(1.5, orddel / 2.5)
  // Plassholdere mellom ankrene (utsagn med tidspunkt): jevnt fordelt, og aldri etter neste anker.
  let i = 0
  while (i < nye.length) {
    if (nye[i].tidSatt) {
      i++
      continue
    }
    let j = i
    while (j < nye.length && !nye[j].tidSatt) j++
    const fra = i > 0 ? nye[i - 1].startSekund : 0
    const til = j < nye.length ? nye[j].startSekund : null
    const antall = j - i
    const steg = til !== null ? (til - fra) / (antall + (i > 0 ? 1 : 0)) : 1
    for (let k = 0; k < antall; k++) {
      nye[i + k].startSekund = i > 0 ? fra + steg * (k + 1) : steg * k
    }
    i = j
  }
  // Sluttid for plassholderne: starten på neste utsagn (eller ett sekund etter).
  nye.forEach((y, n) => {
    if (!y.tidSatt) y.sluttSekund = nye[n + 1] ? nye[n + 1].startSekund : y.startSekund + 1
  })
  if (mal.sluttSekund > (nye[nye.indexOf(mal) + 1]?.startSekund ?? Infinity)) mal.sluttSekund = nye[nye.indexOf(mal) + 1].startSekund
  const endret = nye.filter((y, n) => y.startSekund !== ytringer[n].startSekund || y.sluttSekund !== ytringer[n].sluttSekund || y.tidSatt !== ytringer[n].tidSatt)
  const gamle = new Map(ytringer.map((y) => [y.id, y]))
  const settinger = (verdier: (y: Ytring) => Ytring) => (): Setning[] =>
    endret.flatMap((y) => {
      const v = verdier(y)
      return [
        { sql: 'UPDATE ytring SET start_sekund = ?, slutt_sekund = ?, tid_satt = ?, endret = ? WHERE id = ?', parametre: [v.startSekund, v.sluttSekund, v.tidSatt ? 1 : 0, na, v.id] },
        // Kodede utdrag (segmenter) som starter eller slutter i utsagnet følger med.
        { sql: 'UPDATE segment SET start_sekund = ? WHERE ytring_id_start = ?', parametre: [v.startSekund, v.id] },
        { sql: 'UPDATE segment SET slutt_sekund = ? WHERE ytring_id_slutt = ?', parametre: [v.sluttSekund, v.id] },
      ]
    })
  return {
    etikett: 'Sett tidspunkt',
    prosjektId,
    gjor: settinger((y) => y),
    angre: settinger((y) => gamle.get(y.id)!),
  }
}

/**
 * Fjerner et utsagn (skjuler det), sammen med kodede utdrag og sitater som starter eller slutter i det. Brukes når all tekst er slettet fra
 * utsagnet. Kan angres: det som ble skjult her, er merket med samme tidspunkt og hentes tilbake.
 */
export function byggSlettYtringKommando(prosjektId: string, ytring: Ytring): Kommando {
  const na = naTidsstempel()
  const segmenter = '(SELECT id FROM segment WHERE slettet = 1 AND endret = ? AND (ytring_id_start = ? OR ytring_id_slutt = ?))'
  return {
    etikett: 'Fjern utsagn',
    prosjektId,
    gjor: () => [
      { sql: 'UPDATE sitat SET slettet = 1, endret = ? WHERE slettet = 0 AND segment_id IN (SELECT id FROM segment WHERE slettet = 0 AND (ytring_id_start = ? OR ytring_id_slutt = ?))', parametre: [na, ytring.id, ytring.id] },
      { sql: 'UPDATE segment SET slettet = 1, endret = ? WHERE slettet = 0 AND (ytring_id_start = ? OR ytring_id_slutt = ?)', parametre: [na, ytring.id, ytring.id] },
      { sql: 'UPDATE ytring SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, ytring.id] },
    ],
    angre: () => [
      { sql: `UPDATE sitat SET slettet = 0 WHERE slettet = 1 AND endret = ? AND segment_id IN ${segmenter}`, parametre: [na, na, ytring.id, ytring.id] },
      { sql: 'UPDATE segment SET slettet = 0 WHERE slettet = 1 AND endret = ? AND (ytring_id_start = ? OR ytring_id_slutt = ?)', parametre: [na, ytring.id, ytring.id] },
      { sql: 'UPDATE ytring SET slettet = 0, endret = ? WHERE id = ?', parametre: [ytring.endret, ytring.id] },
    ],
  }
}

export function byggSettMarkertUsikkerKommando(
  prosjektId: string,
  ytring: Ytring,
  markert: boolean,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: markert ? 'Marker som usikker' : 'Fjern usikker-merking',
    prosjektId,
    gjor: () => [
      { sql: 'UPDATE ytring SET markert_usikker = ?, endret = ? WHERE id = ?', parametre: [markert ? 1 : 0, na, ytring.id] },
    ],
    angre: () => [
      {
        sql: 'UPDATE ytring SET markert_usikker = ?, endret = ? WHERE id = ?',
        parametre: [ytring.markertUsikker ? 1 : 0, ytring.endret, ytring.id],
      },
    ],
  }
}

/** Endrer taler for ett eller flere valgte ytringer samtidig. */
export function byggEndreTalerKommando(
  prosjektId: string,
  ytringer: Ytring[],
  nyttTalernavn: string,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Endre taler til «${nyttTalernavn}»`,
    prosjektId,
    gjor: () =>
      ytringer.map((y) => ({
        sql: 'UPDATE ytring SET taler = ?, endret = ? WHERE id = ?',
        parametre: [nyttTalernavn, na, y.id],
      })),
    angre: () =>
      ytringer.map((y) => ({
        sql: 'UPDATE ytring SET taler = ?, endret = ? WHERE id = ?',
        parametre: [y.taler, y.endret, y.id],
      })),
  }
}

/** Slår sammen to tidsmessig påfølgende ytringer til én. */
export function byggSlaSammenYtringerKommando(
  prosjektId: string,
  forste: Ytring,
  andre: Ytring,
): Kommando {
  const na = naTidsstempel()
  const resultat = slaSammenYtringer(forste, andre)
  // Ordene med tid følger med: begge utsagnenes ord settes sammen (ord uten tid fra den ene siden blir «ny»).
  const harOrd = Boolean(forste.ordTidskoder?.length || andre.ordTidskoder?.length)
  const ordSammen = harOrd ? avstemOrd([...(forste.ordTidskoder ?? []), ...(andre.ordTidskoder ?? [])], resultat.tekst) : null
  return {
    etikett: 'Slå sammen ytringer',
    prosjektId,
    gjor: () => [
      {
        sql: 'UPDATE ytring SET taler = ?, start_sekund = ?, slutt_sekund = ?, tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [resultat.taler, resultat.startSekund, resultat.sluttSekund, resultat.tekst, tilJson(ordSammen), na, forste.id],
      },
      { sql: 'UPDATE ytring SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, andre.id] },
    ],
    angre: () => [
      {
        sql: 'UPDATE ytring SET taler = ?, start_sekund = ?, slutt_sekund = ?, tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [forste.taler, forste.startSekund, forste.sluttSekund, forste.tekst, tilJson(forste.ordTidskoder), forste.endret, forste.id],
      },
      { sql: 'UPDATE ytring SET slettet = 0, endret = ? WHERE id = ?', parametre: [andre.endret, andre.id] },
    ],
  }
}

/** Splitter én ytring i to ved en tekstposisjon. */
export function byggSplittYtringKommando(
  prosjektId: string,
  ytring: Ytring,
  tekstposisjon: number,
): Kommando {
  const na = naTidsstempel()
  const nyId = crypto.randomUUID()
  const resultat = splittYtring(ytring, tekstposisjon)
  // Ordene med tid deles på samme sted som teksten.
  const gamleOrd = ytring.ordTidskoder ?? []
  const antallForste = ordIKTekst(resultat.forste.tekst).length
  const ordForste = gamleOrd.length > 0 ? avstemOrd(gamleOrd.slice(0, antallForste), resultat.forste.tekst) : null
  const ordAndre = gamleOrd.length > 0 ? avstemOrd(gamleOrd.slice(antallForste), resultat.andre.tekst) : null
  return {
    etikett: 'Splitt ytring',
    prosjektId,
    gjor: () => [
      {
        sql: 'UPDATE ytring SET tekst = ?, start_sekund = ?, slutt_sekund = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [resultat.forste.tekst, resultat.forste.startSekund, resultat.forste.sluttSekund, tilJson(ordForste), na, ytring.id],
      },
      {
        sql: `INSERT INTO ytring (id, opprettet, endret, opphav, slettet, transkripsjon_id, taler, start_sekund, slutt_sekund, tekst, ord_tidskoder, markert_usikker)
              VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, 0)`,
        parametre: [
          nyId,
          na,
          na,
          ytring.transkripsjonId,
          ytring.taler,
          resultat.andre.startSekund,
          resultat.andre.sluttSekund,
          resultat.andre.tekst,
          tilJson(ordAndre),
        ],
      },
    ],
    angre: () => [
      { sql: 'DELETE FROM ytring WHERE id = ?', parametre: [nyId] },
      {
        sql: 'UPDATE ytring SET tekst = ?, start_sekund = ?, slutt_sekund = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [ytring.tekst, ytring.startSekund, ytring.sluttSekund, tilJson(ytring.ordTidskoder), ytring.endret, ytring.id],
      },
    ],
  }
}

/** Erstatter teksten i flere ytringer samtidig som én angrebar handling. */
export function byggSokOgErstattKommando(
  prosjektId: string,
  endringer: { ytring: Ytring; nyTekst: string }[],
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Søk og erstatt (${endringer.length} ytringer)`,
    prosjektId,
    gjor: () =>
      endringer.map(({ ytring, nyTekst }) => ({
        sql: 'UPDATE ytring SET tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [nyTekst, tilJson(nyeOrdTidskoder(ytring, nyTekst)), na, ytring.id],
      })),
    angre: () =>
      endringer.map(({ ytring }) => ({
        sql: 'UPDATE ytring SET tekst = ?, ord_tidskoder = ?, endret = ? WHERE id = ?',
        parametre: [ytring.tekst, tilJson(ytring.ordTidskoder), ytring.endret, ytring.id],
      })),
  }
}

export function byggSettSesjonStatusKommando(
  prosjektId: string,
  sesjonId: string,
  gammelStatus: SesjonStatus,
  nyStatus: SesjonStatus,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Sett status: ${nyStatus}`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE sesjon SET status = ?, endret = ? WHERE id = ?', parametre: [nyStatus, na, sesjonId] } as Setning],
    angre: () => [{ sql: 'UPDATE sesjon SET status = ?, endret = ? WHERE id = ?', parametre: [gammelStatus, na, sesjonId] } as Setning],
  }
}

export function byggSettModeratorKommando(prosjektId: string, sesjonId: string, gammel: string, ny: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: ny ? `Endre moderator: ${ny}` : 'Fjern moderator',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE sesjon SET moderator = ?, endret = ? WHERE id = ?', parametre: [ny, na, sesjonId] } as Setning],
    angre: () => [{ sql: 'UPDATE sesjon SET moderator = ?, endret = ? WHERE id = ?', parametre: [gammel, na, sesjonId] } as Setning],
  }
}

/** Legger til et utsagn i teksten (for hånd), og kan angres. Plasseres mellom naboene etter tid. */
export function byggLeggTilYtringKommando(
  prosjektId: string,
  transkripsjonId: string,
  utsagn: { taler: string; tekst: string; start: number; slutt: number; /** Usann når tidspunktet bare er en plassholder (tekst uten tidspunkt). */ tidSatt?: boolean },
): { kommando: Kommando; ytringId: string } {
  const na = naTidsstempel()
  const ytringId = crypto.randomUUID()
  return {
    ytringId,
    kommando: {
      etikett: 'Legg til utsagn',
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO ytring (id, opprettet, endret, opphav, slettet, transkripsjon_id, taler, start_sekund, slutt_sekund, tekst, ord_tidskoder, tid_satt)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, NULL, ?)`,
          parametre: [ytringId, na, na, transkripsjonId, utsagn.taler, utsagn.start, utsagn.slutt, utsagn.tekst, utsagn.tidSatt === false ? 0 : 1],
        },
      ],
      angre: () => [{ sql: 'DELETE FROM ytring WHERE id = ?', parametre: [ytringId] }],
    },
  }
}
