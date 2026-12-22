// Forhåndsvisning av PDF-en: selve PDF-en som lastes ned, vist i nettleserens egen PDF-visning, så det man ser er det man får. Den lages på nytt
// (etter et lite opphold) når valgene endres. Teksten står også i RapportForhandsvisning, som skjules visuelt men leses opp og kan søkes i.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { genererRapportPdf } from '../eksport/pdf-eksport'
import type { Rapportinnhold } from '../eksport/rapport-modell'

export function PdfForhandsvisning({ innhold }: { innhold: Rapportinnhold }) {
  const [url, setUrl] = useState<string | null>(null)
  const sist = useRef<string | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const ny = URL.createObjectURL(genererRapportPdf(innhold))
        if (sist.current) URL.revokeObjectURL(sist.current)
        sist.current = ny
        setUrl(ny)
      } catch {
        setUrl(null)
      }
    }, 250)
    return () => window.clearTimeout(id)
  }, [innhold])

  // Frigjør den siste PDF-en når visningen forsvinner.
  useEffect(
    () => () => {
      if (sist.current) URL.revokeObjectURL(sist.current)
    },
    [],
  )

  if (!url) return <p aria-busy="true">{t.rapport.laster}</p>
  return (
    <div className="pdfforhandsvisning">
      <iframe className="pdfforhandsvisning__ramme" title={t.rapport.pdfForhandsvisning} src={`${url}#toolbar=0&navpanes=0`} />
      <a className="pdfforhandsvisning__lenke" href={url} target="_blank" rel="noreferrer">
        {t.rapport.pdfApneINyFane}
      </a>
    </div>
  )
}
