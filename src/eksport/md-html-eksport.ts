// Eksport til Markdown og HTML, fra samme nøytrale Rapportinnhold som PDF og
// PowerPoint bruker: temaer med beskrivelse, koder, sitater og undertemaer.
import { logoSvg } from './logo'
import { gruppertEtterPrioritet, type Rapportinnhold, type RapportTema } from './rapport-modell'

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
  const ut: Innholdsoppforing[] = [{ tekst: 'Sammendrag', niva: 1 }]
  if (innhold.metodetekst.length > 0) ut.push({ tekst: 'Metode og dokumentasjon', niva: 1 })
  if (innhold.funn.length > 0) {
    ut.push({ tekst: 'Funn', niva: 1 })
    for (const g of gruppertEtterPrioritet(innhold.funn)) {
      ut.push({ tekst: g.tittel, niva: 2 })
      for (const { funn, nummer } of g.funn) ut.push({ tekst: `Funn ${nummer}: ${funn.tittel}`, niva: 3 })
    }
  }
  if (innhold.temaer.length > 0) {
    ut.push({ tekst: innhold.funn.length > 0 ? 'Øvrige temaer' : 'Temaer', niva: 1 })
    innhold.temaer.forEach((t, i) => ut.push({ tekst: `${i + 1} ${t.navn}`, niva: 2 }))
  }
  if (innhold.tiltak.length > 0) ut.push({ tekst: 'Tiltak', niva: 1 })
  if (innhold.vedleggTemaer.length > 0) ut.push({ tekst: 'Vedlegg: alle temaer', niva: 1 })
  if (innhold.vedleggKodebok.length > 0) ut.push({ tekst: 'Vedlegg: kodebok', niva: 1 })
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

  linjer.push('## Sammendrag', '', innhold.sammendrag.innledning, '')
  for (const p of innhold.sammendrag.punkter) linjer.push(`- **${p.tittel}:** ${p.tekst}`)
  if (innhold.sammendrag.punkter.length > 0) linjer.push('')

  if (innhold.metodetekst.length > 0) {
    linjer.push('## Metode og dokumentasjon', '')
    for (const avsnitt of innhold.metodetekst) linjer.push(avsnitt, '')
  }

  // Funnene er fundamentet: tittel, beskrivelse og tiltak, og temaene funnet bygger på (med sitater) under.
  if (innhold.funn.length > 0) {
    linjer.push('## Funn', '', '*Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.*', '')
    for (const g of gruppertEtterPrioritet(innhold.funn)) {
      linjer.push(`### ${g.tittel}`, '')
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
    linjer.push(innhold.funn.length > 0 ? '## Øvrige temaer' : '## Temaer', '')
    innhold.temaer.forEach((t, i) => mdTema(linjer, t, 3, String(i + 1)))
  }

  if (innhold.tiltak.length > 0) {
    linjer.push('## Tiltak', '')
    for (const tl of innhold.tiltak) {
      linjer.push(`### Funn ${tl.funnNummer}: ${tl.funnTittel}`, '')
      for (const a of tl.punkter) linjer.push(`- ${a}`)
      linjer.push('')
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    linjer.push('## Vedlegg: alle temaer', '')
    innhold.vedleggTemaer.forEach((t, i) => mdTema(linjer, t, 3, String(i + 1)))
  }
  if (innhold.vedleggKodebok.length > 0) {
    linjer.push('## Vedlegg: kodebok', '')
    for (const k of innhold.vedleggKodebok) linjer.push(`- **${k.navn}**: ${k.definisjon}`)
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

  deler.push(`<main><h2 id="${idFor('Sammendrag')}">Sammendrag</h2><p>${escapeHtml(innhold.sammendrag.innledning)}</p><ul>`)
  for (const p of innhold.sammendrag.punkter) deler.push(`<li><strong>${escapeHtml(p.tittel)}:</strong> ${escapeHtml(p.tekst)}</li>`)
  deler.push('</ul>')

  if (innhold.metodetekst.length > 0) {
    deler.push(`<h2 id="${idFor('Metode og dokumentasjon')}">Metode og dokumentasjon</h2>`)
    for (const avsnitt of innhold.metodetekst) deler.push(`<p>${escapeHtml(avsnitt)}</p>`)
  }

  if (innhold.funn.length > 0) {
    deler.push(`<h2 id="${idFor('Funn')}">Funn</h2><p><small>Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.</small></p>`)
    for (const g of gruppertEtterPrioritet(innhold.funn)) {
      deler.push(`<h3 id="${idFor(g.tittel)}">${escapeHtml(g.tittel)}</h3>`)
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
    const kapittel = innhold.funn.length > 0 ? 'Øvrige temaer' : 'Temaer'
    deler.push(`<h2 id="${idFor(kapittel)}">${kapittel}</h2>`)
    innhold.temaer.forEach((t, i) => htmlTema(deler, t, 3, String(i + 1), idFor))
  }

  if (innhold.tiltak.length > 0) {
    deler.push(`<h2 id="${idFor('Tiltak')}">Tiltak</h2>`)
    for (const tl of innhold.tiltak) {
      deler.push(`<h3 id="${idFor(`Funn ${tl.funnNummer}: ${tl.funnTittel}`)}">Funn ${tl.funnNummer}: ${escapeHtml(tl.funnTittel)}</h3><ul>${tl.punkter.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`)
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    deler.push(`<h2 id="${idFor('Vedlegg: alle temaer')}">Vedlegg: alle temaer</h2>`)
    innhold.vedleggTemaer.forEach((t, i) => htmlTema(deler, t, 3, String(i + 1), idFor))
  }
  if (innhold.vedleggKodebok.length > 0) {
    deler.push(`<h2 id="${idFor('Vedlegg: kodebok')}">Vedlegg: kodebok</h2><ul>`)
    for (const k of innhold.vedleggKodebok) deler.push(`<li><strong>${escapeHtml(k.navn)}</strong>: ${escapeHtml(k.definisjon)}</li>`)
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
