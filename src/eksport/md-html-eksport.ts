// Eksport til Markdown og HTML, fra samme nøytrale Rapportinnhold som PDF og
// PowerPoint bruker: temaer med beskrivelse, koder, sitater og undertemaer.
import { logoSvg } from './logo'
import { kapittel as kapittelFor, nummerertFunngrupper, rapportKapitler, type Rapportinnhold, type RapportTema } from './rapport-modell'

/** Anker som i GitHub og de fleste Markdown-visere: små bokstaver, uten tegnsetting, mellomrom blir bindestrek. */
export function ankerFor(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

/** Deler ut unike anker i den rekkefølgen overskriftene står (som Markdown-visere gjør: «-1», «-2» på gjentakelser). */
export function ankerTeller(): (tekst: string) => string {
  const brukt = new Map<string, number>()
  return (tekst) => {
    const grunn = ankerFor(tekst)
    const n = brukt.get(grunn) ?? 0
    brukt.set(grunn, n + 1)
    return n === 0 ? grunn : `${grunn}-${n}`
  }
}

interface Innholdsoppforing {
  tekst: string
  niva: 1 | 2 | 3
}

/** Innholdsfortegnelsen: hovedkapitlene, funnene og temaene, som i PDF-en. */
function innholdsoppforinger(innhold: Rapportinnhold): Innholdsoppforing[] {
  const ut: Innholdsoppforing[] = []
  for (const k of rapportKapitler(innhold)) {
    ut.push({ tekst: k.tittel, niva: 1 })
    if (k.id === 'funn') {
      for (const g of nummerertFunngrupper(innhold)) {
        ut.push({ tekst: g.tittelMedNr, niva: 2 })
        for (const { funn, nummer } of g.funn) ut.push({ tekst: `Funn ${nummer}: ${funn.tittel}`, niva: 3 })
      }
    }
    if (k.id === 'ovrige') innhold.temaer.forEach((t, i) => ut.push({ tekst: `${k.nr}.${i + 1} ${t.navn}`, niva: 2 }))
  }
  return ut
}

function escapeHtml(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function dato(innhold: Rapportinnhold): string {
  return `Generert ${new Date(innhold.metadata.genereringsdato).toLocaleDateString('nb-NO')}${innhold.metadata.versjon ? ` — versjon ${innhold.metadata.versjon}` : ''}`
}

function utdragTekst(t: RapportTema): string {
  return `${t.antallUtdrag === 1 ? '1 sitat' : `${t.antallUtdrag} sitater`} fra ${t.antallDeltakere === 1 ? '1 deltaker' : `${t.antallDeltakere} deltakere`}`
}

function mdTema(linjer: string[], t: RapportTema, niva: number, nummer: string): void {
  linjer.push(`${'#'.repeat(Math.min(niva, 6))} ${nummer} ${t.navn}`, '')
  if (t.beskrivelse.trim()) linjer.push(t.beskrivelse.trim(), '')
  linjer.push(`*${utdragTekst(t)}${t.koder.length > 0 ? ` · Koder: ${t.koder.join(', ')}` : ''}*`, '')
  for (const s of t.sitater) linjer.push(s.referanse ? `> ${s.tekst} — ${s.referanse}` : `> ${s.tekst}`, '')
  t.undertemaer.forEach((u, i) => mdTema(linjer, u, niva + 1, `${nummer}.${i + 1}`))
}

export function genererRapportMarkdown(innhold: Rapportinnhold): string {
  const linjer: string[] = []
  linjer.push(`# ${innhold.metadata.prosjektNavn}`, '')
  if (innhold.metadata.forskningssporsmal) linjer.push(`*${innhold.metadata.forskningssporsmal}*`, '')
  linjer.push(dato(innhold), '')

  // Innholdsfortegnelse med lenker til kapitlene (anker som Markdown-visere lager av overskriftene).
  linjer.push('## Innhold', '')
  const oppforinger = innholdsoppforinger(innhold)
  // Tiltakskapitlet og vedleggene har egne overskrifter; funnene og temaene lenkes til første forekomst.
  for (const o of oppforinger) linjer.push(`${'  '.repeat(o.niva - 1)}- [${o.tekst}](#${ankerFor(o.tekst)})`)
  linjer.push('')

  linjer.push(`## ${kapittelFor(innhold, 'sammendrag').tittel}`, '', innhold.sammendrag.innledning, '')
  for (const p of innhold.sammendrag.punkter) linjer.push(`- **${p.tittel}:** ${p.tekst}`)
  if (innhold.sammendrag.punkter.length > 0) linjer.push('')

  if (innhold.metodetekst.length > 0) {
    linjer.push(`## ${kapittelFor(innhold, 'metode').tittel}`, '')
    for (const avsnitt of innhold.metodetekst) linjer.push(avsnitt, '')
  }

  // Funnene er fundamentet: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitater) under.
  if (innhold.funn.length > 0) {
    linjer.push(`## ${kapittelFor(innhold, 'funn').tittel}`, '', '*Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.*', '')
    for (const g of nummerertFunngrupper(innhold)) {
      linjer.push(`### ${g.tittelMedNr}`, '')
      for (const { funn: f, nummer } of g.funn) {
        linjer.push(`#### Funn ${nummer}: ${f.tittel}`, '', `*${[f.kategori, `${f.antallDeltakere} deltaker(e)`].filter(Boolean).join(' · ')}*`, '', f.innsikt, '')
        if (f.temaer.length > 0) linjer.push(`*Bygger på ${f.temaer.length === 1 ? 'temaet' : 'temaene'}: ${f.temaer.join(', ')}*`, '')
        if (f.anbefalinger.length > 0) {
          linjer.push('**Tiltak**', '')
          for (const a of f.anbefalinger) linjer.push(`- ${a}`)
          linjer.push('')
        }
        for (const s of f.sitater) linjer.push(s.referanse ? `> ${s.renskeTekst} — ${s.referanse}` : `> ${s.renskeTekst}`, '')
        f.temaDetaljer.forEach((t, j) => mdTema(linjer, t, 5, `${nummer}.${j + 1}`))
      }
    }
  }

  if (innhold.temaer.length > 0) {
    const ovrige = kapittelFor(innhold, 'ovrige')
    linjer.push(`## ${ovrige.tittel}`, '')
    innhold.temaer.forEach((t, i) => mdTema(linjer, t, 3, `${ovrige.nr}.${i + 1}`))
  }

  if (innhold.tiltak.length > 0) {
    linjer.push(`## ${kapittelFor(innhold, 'tiltak').tittel}`, '')
    for (const tl of innhold.tiltak) {
      linjer.push(`### Funn ${tl.funnNummer}: ${tl.funnTittel}`, '')
      for (const a of tl.punkter) linjer.push(`- ${a}`)
      linjer.push('')
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    const vedlegg = kapittelFor(innhold, 'vedleggTemaer')
    linjer.push(`## ${vedlegg.tittel}`, '')
    innhold.vedleggTemaer.forEach((t, i) => mdTema(linjer, t, 3, `${vedlegg.nr}.${i + 1}`))
  }
  if (innhold.vedleggKodebok.length > 0) {
    linjer.push(`## ${kapittelFor(innhold, 'vedleggKodebok').tittel}`, '')
    for (const k of innhold.vedleggKodebok) linjer.push(`- ${k.navn}`)
  }
  return linjer.join('\n')
}

type IdFor = (tekst: string) => string

function htmlTema(deler: string[], t: RapportTema, niva: number, nummer: string, idFor: IdFor): void {
  const h = Math.min(niva, 6)
  const tittel = `${nummer} ${t.navn}`
  deler.push(`<section><h${h} id="${idFor(tittel)}">${escapeHtml(tittel)}</h${h}>`)
  if (t.beskrivelse.trim()) deler.push(`<p>${escapeHtml(t.beskrivelse.trim())}</p>`)
  deler.push(`<p><small>${escapeHtml(utdragTekst(t))}${t.koder.length > 0 ? ` · Koder: ${escapeHtml(t.koder.join(', '))}` : ''}</small></p>`)
  for (const s of t.sitater) deler.push(`<blockquote>${escapeHtml(s.tekst)}${s.referanse ? ` — ${escapeHtml(s.referanse)}` : ''}</blockquote>`)
  t.undertemaer.forEach((u, i) => htmlTema(deler, u, niva + 1, `${nummer}.${i + 1}`, idFor))
  deler.push('</section>')
}

export function genererRapportHtml(innhold: Rapportinnhold): string {
  const deler: string[] = []
  const idFor = ankerTeller()
  // Forsiden og innholdsfortegnelsen (med lenker til kapitlene) først, som i PDF-en; så rapporten, hvert hovedkapittel på ny side når den skrives ut.
  deler.push(`<header class="forside">${logoSvg(44)}<h1>${escapeHtml(innhold.metadata.prosjektNavn)}</h1>`)
  if (innhold.metadata.forskningssporsmal) deler.push(`<p class="sporsmal">${escapeHtml(innhold.metadata.forskningssporsmal)}</p>`)
  deler.push(`<p class="dato">${escapeHtml(dato(innhold))}</p></header>`)
  deler.push(`<nav aria-labelledby="${idFor('Innhold')}"><h2 id="innhold">Innhold</h2><ul>`)
  for (const o of innholdsoppforinger(innhold)) deler.push(`<li class="niva${o.niva}"><a href="#${ankerFor(o.tekst)}">${escapeHtml(o.tekst)}</a></li>`)
  deler.push('</ul></nav>')

  const sammendragTittel = kapittelFor(innhold, 'sammendrag').tittel
  deler.push(`<main><h2 id="${idFor(sammendragTittel)}">${escapeHtml(sammendragTittel)}</h2><p>${escapeHtml(innhold.sammendrag.innledning)}</p><ul>`)
  for (const p of innhold.sammendrag.punkter) deler.push(`<li><strong>${escapeHtml(p.tittel)}:</strong> ${escapeHtml(p.tekst)}</li>`)
  deler.push('</ul>')

  if (innhold.metodetekst.length > 0) {
    const metodeTittel = kapittelFor(innhold, 'metode').tittel
    deler.push(`<h2 id="${idFor(metodeTittel)}">${escapeHtml(metodeTittel)}</h2>`)
    for (const avsnitt of innhold.metodetekst) deler.push(`<p>${escapeHtml(avsnitt)}</p>`)
  }

  if (innhold.funn.length > 0) {
    const funnTittel = kapittelFor(innhold, 'funn').tittel
    deler.push(`<h2 id="${idFor(funnTittel)}">${escapeHtml(funnTittel)}</h2><p><small>Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.</small></p>`)
    for (const g of nummerertFunngrupper(innhold)) {
      deler.push(`<h3 id="${idFor(g.tittelMedNr)}">${escapeHtml(g.tittelMedNr)}</h3>`)
      for (const { funn: f, nummer } of g.funn) {
        const tittel = `Funn ${nummer}: ${f.tittel}`
        deler.push(`<section><h4 id="${idFor(tittel)}">${escapeHtml(tittel)}</h4><p><em>${escapeHtml([f.kategori, `${f.antallDeltakere} deltaker(e)`].filter(Boolean).join(' · '))}</em></p><p>${escapeHtml(f.innsikt)}</p>`)
        if (f.temaer.length > 0) deler.push(`<p><small>Bygger på ${f.temaer.length === 1 ? 'temaet' : 'temaene'}: ${escapeHtml(f.temaer.join(', '))}</small></p>`)
        if (f.anbefalinger.length > 0) deler.push(`<p><strong>Tiltak</strong></p><ul>${f.anbefalinger.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`)
        for (const s of f.sitater) deler.push(`<blockquote>${escapeHtml(s.renskeTekst)}${s.referanse ? ` — ${escapeHtml(s.referanse)}` : ''}</blockquote>`)
        f.temaDetaljer.forEach((t, j) => htmlTema(deler, t, 5, `${nummer}.${j + 1}`, idFor))
        deler.push('</section>')
      }
    }
  }

  if (innhold.temaer.length > 0) {
    const ovrige = kapittelFor(innhold, 'ovrige')
    deler.push(`<h2 id="${idFor(ovrige.tittel)}">${escapeHtml(ovrige.tittel)}</h2>`)
    innhold.temaer.forEach((t, i) => htmlTema(deler, t, 3, `${ovrige.nr}.${i + 1}`, idFor))
  }

  if (innhold.tiltak.length > 0) {
    const tiltakTittel = kapittelFor(innhold, 'tiltak').tittel
    deler.push(`<h2 id="${idFor(tiltakTittel)}">${escapeHtml(tiltakTittel)}</h2>`)
    for (const tl of innhold.tiltak) {
      deler.push(`<h3 id="${idFor(`Funn ${tl.funnNummer}: ${tl.funnTittel}`)}">Funn ${tl.funnNummer}: ${escapeHtml(tl.funnTittel)}</h3><ul>${tl.punkter.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`)
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    const vedlegg = kapittelFor(innhold, 'vedleggTemaer')
    deler.push(`<h2 id="${idFor(vedlegg.tittel)}">${escapeHtml(vedlegg.tittel)}</h2>`)
    innhold.vedleggTemaer.forEach((t, i) => htmlTema(deler, t, 3, `${vedlegg.nr}.${i + 1}`, idFor))
  }
  if (innhold.vedleggKodebok.length > 0) {
    const kodebokTittel = kapittelFor(innhold, 'vedleggKodebok').tittel
    deler.push(`<h2 id="${idFor(kodebokTittel)}">${escapeHtml(kodebokTittel)}</h2><ul>`)
    for (const k of innhold.vedleggKodebok) deler.push(`<li>${escapeHtml(k.navn)}</li>`)
    deler.push('</ul>')
  }
  deler.push('</main>')

  const stil =
    'body{font-family:system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#1f2937}' +
    'blockquote{margin:1rem 0;padding:.25rem 1rem;border-left:4px solid #0B6259;font-style:italic}small{color:#6b7280}' +
    'h2{border-bottom:3px solid #224579;padding-bottom:.25rem;margin-top:3rem;break-before:page}' +
    '.forside{padding:4rem 0 3rem}.forside svg{display:block;height:2.75rem;margin-bottom:2.5rem}.forside h1{margin:0 0 1rem;font-size:2.4rem;line-height:1.15}.sporsmal{font-size:1.15rem;margin:0 0 1rem}.dato{color:#6b7280}' +
    'nav h2{margin-top:0;break-before:page}nav ul{list-style:none;padding:0}nav li{margin:.2rem 0}nav .niva1{font-weight:700;margin-top:.8rem}nav .niva2{padding-left:1.5rem}nav .niva3{padding-left:3rem}nav a{color:#224579;text-decoration:none}nav a:hover{text-decoration:underline}' +
    'main>h2:first-child{break-before:page}html{scroll-behavior:smooth}'
  return `<!doctype html>\n<html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(innhold.metadata.prosjektNavn)}</title><style>${stil}</style></head><body>${deler.join('\n')}</body></html>`
}
