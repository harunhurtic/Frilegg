// Forhåndsvisning av Markdown: filen vist slik en Markdown-leser viser den (overskrifter, lister, sitater og lenker i innholdsfortegnelsen), med en vekslingsknapp til selve koden.
import { Fragment, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ToggleGroup } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { ankerTeller } from '../eksport/md-html-eksport'

/** Fet skrift, kursiv og lenker, som rapporten bruker. */
function inline(tekst: string, hopp: (e: MouseEvent<HTMLAnchorElement>, anker: string) => void): ReactNode[] {
  const deler: ReactNode[] = []
  const monster = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(#([^)]+)\)/g
  let sist = 0
  let treff: RegExpExecArray | null
  while ((treff = monster.exec(tekst))) {
    if (treff.index > sist) deler.push(tekst.slice(sist, treff.index))
    if (treff[1] !== undefined) deler.push(<strong key={treff.index}>{inline(treff[1], hopp)}</strong>)
    else if (treff[2] !== undefined) deler.push(<em key={treff.index}>{treff[2]}</em>)
    else deler.push(<a key={treff.index} href={`#${treff[4]}`} onClick={(e) => hopp(e, treff![4])}>{treff[3]}</a>)
    sist = treff.index + treff[0].length
  }
  if (sist < tekst.length) deler.push(tekst.slice(sist))
  return deler
}

export function MarkdownForhandsvisning({ markdown }: { markdown: string }) {
  const [visning, setVisning] = useState<'gjengitt' | 'kode'>('gjengitt')
  const ramme = useRef<HTMLDivElement>(null)

  function hopp(e: MouseEvent<HTMLAnchorElement>, anker: string) {
    e.preventDefault()
    ramme.current?.querySelector(`[data-anker="${CSS.escape(anker)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const gjengitt = useMemo(() => {
    const ut: ReactNode[] = []
    const anker = ankerTeller()
    const linjer = markdown.split('\n')
    let i = 0
    while (i < linjer.length) {
      const l = linjer[i]
      const overskrift = l.match(/^(#{1,6}) (.+)$/)
      if (overskrift) {
        const niva = overskrift[1].length
        const H = `h${niva}` as 'h1'
        ut.push(<H key={i} data-anker={anker(overskrift[2])}>{inline(overskrift[2], hopp)}</H>)
        i++
      } else if (/^\s*- /.test(l)) {
        const punkter: ReactNode[] = []
        const start = i
        while (i < linjer.length && /^\s*- /.test(linjer[i])) {
          const innrykk = (linjer[i].match(/^ */)?.[0].length ?? 0) / 2
          punkter.push(<li key={i} style={innrykk > 0 ? { marginLeft: `${innrykk * 20}px` } : undefined}>{inline(linjer[i].replace(/^\s*- /, ''), hopp)}</li>)
          i++
        }
        ut.push(<ul key={start}>{punkter}</ul>)
      } else if (l.startsWith('> ')) {
        ut.push(<blockquote key={i}>{inline(l.slice(2), hopp)}</blockquote>)
        i++
      } else if (l.trim() === '') {
        i++
      } else {
        ut.push(<p key={i}>{inline(l, hopp)}</p>)
        i++
      }
    }
    return ut
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markdown])

  return (
    <div className="mdforhandsvis">
      <ToggleGroup value={visning} onChange={(v) => setVisning(v as 'gjengitt' | 'kode')} data-size="sm" aria-label={t.rapport.markdownVisning}>
        <ToggleGroup.Item value="gjengitt">{t.rapport.markdownGjengitt}</ToggleGroup.Item>
        <ToggleGroup.Item value="kode">{t.rapport.markdownKode}</ToggleGroup.Item>
      </ToggleGroup>
      {visning === 'kode' ? (
        <pre className="forhandsvis__kode" tabIndex={0} aria-label={t.rapport.markdownForhandsvisning}>
          {markdown}
        </pre>
      ) : (
        <div className="mdforhandsvis__side" ref={ramme} tabIndex={0} role="region" aria-label={t.rapport.markdownForhandsvisning}>
          <Fragment>{gjengitt}</Fragment>
        </div>
      )}
    </div>
  )
}
