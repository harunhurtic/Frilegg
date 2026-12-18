// Lesbare kopier av en sesjons transkripsjon i vtt, srt og docx, for
// prosjektarkivet. Docx er håndrullet minimal OOXML (samme
// teknikk som xlsx-eksport.ts), ikke en fullverdig Word-eksport med
// stiler — bare avsnitt med taler, tidsstempel og tekst.
import { strToU8, zipSync } from 'fflate'
import type { Ytring } from '../domain/types'

function tidTilVtt(sekunder: number): string {
  const t = Math.floor(sekunder / 3600)
  const m = Math.floor((sekunder % 3600) / 60)
  const s = Math.floor(sekunder % 60)
  const ms = Math.round((sekunder - Math.floor(sekunder)) * 1000)
  return `${String(t).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`
}

function tidTilSrt(sekunder: number): string {
  return tidTilVtt(sekunder).replace('.', ',')
}

export function genererVtt(ytringer: Ytring[]): string {
  const linjer = ['WEBVTT', '']
  for (const y of ytringer) {
    linjer.push(`${tidTilVtt(y.startSekund)} --> ${tidTilVtt(y.sluttSekund)}`)
    linjer.push(y.taler ? `<v ${y.taler}>${y.tekst}</v>` : y.tekst)
    linjer.push('')
  }
  return linjer.join('\n')
}

export function genererSrt(ytringer: Ytring[]): string {
  const linjer: string[] = []
  ytringer.forEach((y, i) => {
    linjer.push(String(i + 1))
    linjer.push(`${tidTilSrt(y.startSekund)} --> ${tidTilSrt(y.sluttSekund)}`)
    linjer.push(y.taler ? `${y.taler}: ${y.tekst}` : y.tekst)
    linjer.push('')
  })
  return linjer.join('\n')
}

function xmlEscape(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function docxAvsnitt(y: Ytring): string {
  const etikett = y.taler ? `${y.taler} (${tidTilVtt(y.startSekund)}): ` : `(${tidTilVtt(y.startSekund)}): `
  return `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${xmlEscape(etikett)}</w:t></w:r><w:r><w:t xml:space="preserve">${xmlEscape(y.tekst)}</w:t></w:r></w:p>`
}

/** Minimal, gyldig .docx — ett avsnitt per ytring, ingen stiler eller bilder. */
export function genererTranskripsjonDocx(tittel: string, ytringer: Ytring[]): Blob {
  const dokumentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEscape(tittel)}</w:t></w:r></w:p>
${ytringer.map(docxAvsnitt).join('\n')}
</w:body>
</w:document>`

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const zip = zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'word/document.xml': strToU8(dokumentXml),
  })
  return new Blob([zip as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
