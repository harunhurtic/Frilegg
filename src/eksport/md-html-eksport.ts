// Eksport til Markdown og HTML, fra samme nøytrale Rapportinnhold som PDF og
// PowerPoint bruker: temaer med beskrivelse, koder, sitater og undertemaer.
import type { Rapportinnhold, RapportTema } from './rapport-modell'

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
    innhold.funn.forEach((f, i) => {
      linjer.push(`### Funn ${i + 1}: ${f.tittel}`, '', `*${f.kategori} · prioritet: ${f.prioritet} · ${f.antallDeltakere} deltaker(e)*`, '', f.innsikt, '')
      if (f.temaer.length > 0) linjer.push(`*Bygger på ${f.temaer.length === 1 ? 'temaet' : 'temaene'}: ${f.temaer.join(', ')}*`, '')
      if (f.anbefalinger.length > 0) {
        linjer.push('**Tiltak**', '')
        for (const a of f.anbefalinger) linjer.push(`- ${a}`)
        linjer.push('')
      }
      for (const s of f.sitater) linjer.push(s.referanse ? `> ${s.renskeTekst} — ${s.referanse}` : `> ${s.renskeTekst}`, '')
      f.temaDetaljer.forEach((t, j) => mdTema(linjer, t, 4, `${i + 1}.${j + 1}`))
    })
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

function htmlTema(deler: string[], t: RapportTema, niva: number, nummer: string): void {
  const h = Math.min(niva, 6)
  deler.push(`<section><h${h}>${nummer} ${escapeHtml(t.navn)}</h${h}>`)
  if (t.beskrivelse.trim()) deler.push(`<p>${escapeHtml(t.beskrivelse.trim())}</p>`)
  deler.push(`<p><small>${escapeHtml(utdragTekst(t))}${t.koder.length > 0 ? ` · Koder: ${escapeHtml(t.koder.join(', '))}` : ''}</small></p>`)
  for (const s of t.sitater) deler.push(`<blockquote>${escapeHtml(s.tekst)}${s.referanse ? ` — ${escapeHtml(s.referanse)}` : ''}</blockquote>`)
  t.undertemaer.forEach((u, i) => htmlTema(deler, u, niva + 1, `${nummer}.${i + 1}`))
  deler.push('</section>')
}

export function genererRapportHtml(innhold: Rapportinnhold): string {
  const deler: string[] = []
  deler.push(`<h1>${escapeHtml(innhold.metadata.prosjektNavn)}</h1>`)
  if (innhold.metadata.forskningssporsmal) deler.push(`<p><em>${escapeHtml(innhold.metadata.forskningssporsmal)}</em></p>`)
  deler.push(`<p>${escapeHtml(dato(innhold))}</p>`)

  deler.push(`<h2>Sammendrag</h2><p>${escapeHtml(innhold.sammendrag.innledning)}</p><ul>`)
  for (const p of innhold.sammendrag.punkter) deler.push(`<li><strong>${escapeHtml(p.tittel)}:</strong> ${escapeHtml(p.tekst)}</li>`)
  deler.push('</ul>')

  if (innhold.metodetekst.length > 0) {
    deler.push('<h2>Metode og dokumentasjon</h2>')
    for (const avsnitt of innhold.metodetekst) deler.push(`<p>${escapeHtml(avsnitt)}</p>`)
  }

  if (innhold.funn.length > 0) {
    deler.push('<h2>Funn</h2><p><small>Hvert funn bygger på ett eller flere temaer. Temaene står under funnet, med beskrivelse og sitater.</small></p>')
    innhold.funn.forEach((f, i) => {
      deler.push(`<section><h3>Funn ${i + 1}: ${escapeHtml(f.tittel)}</h3><p><em>${escapeHtml(f.kategori)} · prioritet: ${escapeHtml(f.prioritet)} · ${f.antallDeltakere} deltaker(e)</em></p><p>${escapeHtml(f.innsikt)}</p>`)
      if (f.temaer.length > 0) deler.push(`<p><small>Bygger på ${f.temaer.length === 1 ? 'temaet' : 'temaene'}: ${escapeHtml(f.temaer.join(', '))}</small></p>`)
      if (f.anbefalinger.length > 0) deler.push(`<p><strong>Tiltak</strong></p><ul>${f.anbefalinger.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`)
      for (const s of f.sitater) deler.push(`<blockquote>${escapeHtml(s.renskeTekst)}${s.referanse ? ` — ${escapeHtml(s.referanse)}` : ''}</blockquote>`)
      f.temaDetaljer.forEach((t, j) => htmlTema(deler, t, 4, `${i + 1}.${j + 1}`))
      deler.push('</section>')
    })
  }

  if (innhold.temaer.length > 0) {
    deler.push(innhold.funn.length > 0 ? '<h2>Øvrige temaer</h2>' : '<h2>Temaer</h2>')
    innhold.temaer.forEach((t, i) => htmlTema(deler, t, 3, String(i + 1)))
  }

  if (innhold.tiltak.length > 0) {
    deler.push('<h2>Tiltak</h2>')
    for (const tl of innhold.tiltak) {
      deler.push(`<h3>Funn ${tl.funnNummer}: ${escapeHtml(tl.funnTittel)}</h3><ul>${tl.punkter.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>`)
    }
  }

  if (innhold.vedleggTemaer.length > 0) {
    deler.push('<h2>Vedlegg: alle temaer</h2>')
    innhold.vedleggTemaer.forEach((t, i) => htmlTema(deler, t, 3, String(i + 1)))
  }
  if (innhold.vedleggKodebok.length > 0) {
    deler.push('<h2>Vedlegg: kodebok</h2><ul>')
    for (const k of innhold.vedleggKodebok) deler.push(`<li><strong>${escapeHtml(k.navn)}</strong>: ${escapeHtml(k.definisjon)}</li>`)
    deler.push('</ul>')
  }

  const stil =
    'body{font-family:system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#1f2937}blockquote{margin:1rem 0;padding:.25rem 1rem;border-left:4px solid #0B6259;font-style:italic}small{color:#6b7280}'
  return `<!doctype html>\n<html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(innhold.metadata.prosjektNavn)}</title><style>${stil}</style></head><body>${deler.join('\n')}</body></html>`
}
