// Forhåndsvisning av det valgte formatet, slik at man ser nøyaktig det man
// får når man laster ned: PDF som papir, lysbilder, nettside, Markdown,
// regneark og det visuelle kartet.
import { useEffect, useMemo, useState } from 'react'
import { Button, Paragraph, Tabs } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { RapportForhandsvisning } from './RapportForhandsvisning'
import { hentLerretData, hentXlsxArk, type Format } from './format'
import { byggLysbilder } from '../eksport/pptx-eksport'
import { genererRapportHtml, genererRapportMarkdown } from '../eksport/md-html-eksport'
import { byggLerretSvg } from '../eksport/lerret-eksport'
import type { XlsxArk } from '../eksport/xlsx-eksport'
import type { Rapportinnhold } from '../eksport/rapport-modell'

const MAKS_RADER = 40

function Tabell({ rader }: { rader: (string | number)[][] }) {
  const [topp, ...kropp] = rader
  return (
    <div className="forhandsvis__tabellramme">
      <table className="forhandsvis__tabell">
        <thead>
          <tr>
            {topp.map((c, i) => (
              <th key={i}>{String(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {kropp.slice(0, MAKS_RADER).map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{String(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {kropp.length > MAKS_RADER && <Paragraph data-size="sm">{t.rapport.flereRader(kropp.length - MAKS_RADER)}</Paragraph>}
      {kropp.length === 0 && <Paragraph data-size="sm">{t.rapport.ingenRader}</Paragraph>}
    </div>
  )
}

function Regneark({ prosjektId }: { prosjektId: string }) {
  const [ark, setArk] = useState<XlsxArk[] | null>(null)
  useEffect(() => {
    hentXlsxArk(prosjektId).then(setArk)
  }, [prosjektId])
  if (!ark) return <p aria-busy="true">{t.rapport.laster}</p>
  return (
    <Tabs defaultValue={ark[0].navn} data-size="sm">
      <Tabs.List>
        {ark.map((a) => (
          <Tabs.Tab key={a.navn} value={a.navn}>
            {a.navn} ({Math.max(0, a.rader.length - 1)})
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {ark.map((a) => (
        <Tabs.Panel key={a.navn} value={a.navn}>
          <Tabell rader={a.rader} />
        </Tabs.Panel>
      ))}
    </Tabs>
  )
}

function Kart({ prosjektId, somPdf }: { prosjektId: string; somPdf: boolean }) {
  const [svg, setSvg] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  useEffect(() => {
    hentLerretData(prosjektId).then((d) => setSvg(byggLerretSvg(d)))
  }, [prosjektId])
  if (!svg) return <p aria-busy="true">{t.rapport.laster}</p>
  const tom = !/<rect x="[^"]+" y="[^"]+" width="\d+" height="\d+" rx="(12|10|8)"/.test(svg)
  return (
    <div className="forhandsvis__kart">
      <div className="forhandsvis__kartverktoy">
        <Paragraph data-size="sm">{somPdf ? t.rapport.kartPdfHjelp : t.rapport.kartBildeHjelp}</Paragraph>
        <Button type="button" variant="tertiary" data-size="sm" aria-pressed={full} onClick={() => setFull((v) => !v)}>
          {full ? t.rapport.tilpassBredde : t.rapport.fullStorrelse}
        </Button>
      </div>
      {tom && <Paragraph data-size="sm">{t.rapport.kartTomt}</Paragraph>}
      <div className={`forhandsvis__kartramme${full ? ' forhandsvis__kartramme--full' : ''}`}>
        <img alt={t.rapport.kartAlt} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
      </div>
    </div>
  )
}

interface Props {
  format: Format
  innhold: Rapportinnhold
  prosjektId: string
}

export function FormatForhandsvisning({ format, innhold, prosjektId }: Props) {
  const html = useMemo(() => (format === 'html' ? genererRapportHtml(innhold) : ''), [format, innhold])
  const markdown = useMemo(() => (format === 'markdown' ? genererRapportMarkdown(innhold) : ''), [format, innhold])
  const lysbilder = useMemo(() => (format === 'pptx' ? byggLysbilder(innhold) : []), [format, innhold])

  if (format === 'pdf') return <RapportForhandsvisning innhold={innhold} />
  if (format === 'html') return <iframe className="forhandsvis__ramme" title={t.rapport.nettsideForhandsvisning} sandbox="" srcDoc={html} />
  if (format === 'markdown') return <pre className="forhandsvis__kode" tabIndex={0} aria-label={t.rapport.markdownForhandsvisning}>{markdown}</pre>
  if (format === 'xlsx') return <Regneark prosjektId={prosjektId} />
  if (format === 'kart-png' || format === 'kart-pdf') return <Kart prosjektId={prosjektId} somPdf={format === 'kart-pdf'} />
  return (
    <ol className="forhandsvis__lysbilder" aria-label={t.rapport.lysbilder}>
      {lysbilder.map((b, i) => (
        <li key={i} className={`lysbilde lysbilde--${b.type}`}>
          <span className="lysbilde__nr" aria-hidden="true">{i + 1}</span>
          <h4 className="lysbilde__tittel">{b.tittel}</h4>
          {b.undertittel && <p className="lysbilde__under">{b.undertittel}</p>}
          {b.brodtekst && <p className="lysbilde__tekst">{b.brodtekst}</p>}
          {b.punkter && (
            <ul className="lysbilde__punkter">
              {b.punkter.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ul>
          )}
          {b.sitater?.map((s, j) => (
            <p key={j} className="lysbilde__sitat">{s}</p>
          ))}
        </li>
      ))}
    </ol>
  )
}
