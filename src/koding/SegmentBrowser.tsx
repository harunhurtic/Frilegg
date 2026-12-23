// «Kodede sitater»: alle kodede utdrag på tvers av prosjektets datasett, med de samme kortene og filtrene som «Fremhevede sitater»
// (tema, kode, deltaker og gruppe). Et sitat kan fremheves med stjernen, eller dras til «Fremhevede sitater».
import { useState } from 'react'
import { t } from '../i18n'
import { fjernFremheving, fremhevSegment } from '../kart/fremhev'
import { gaTilSitat } from '../kart/ga-til-sitat'
import { SitatFilter } from '../kart/SitatFilter'
import { SitatKortVisning } from '../kart/SitatKortVisning'
import { filtrerSitater, kodedeElementer, TOMT_SITATFILTER, useSitatData, type SitatElement, type SitatFilterVerdi } from '../kart/sitat-data'

/** Typen på det som dras fra et kodet sitat til «Fremhevede sitater». */
export const SEGMENT_DRA_TYPE = 'application/x-frilegg-segment'

interface SegmentBrowserProps {
  prosjektId: string
  versjon?: number
  onEndret?: () => void
  utenTittel?: boolean
}

export function SegmentBrowser({ prosjektId, versjon = 0, onEndret, utenTittel }: SegmentBrowserProps) {
  const data = useSitatData(prosjektId, versjon)
  const [filter, setFilter] = useState<SitatFilterVerdi>(TOMT_SITATFILTER)
  const synlige = filtrerSitater(kodedeElementer(data), filter, data.grupper)

  async function veksleFremheving(e: SitatElement) {
    const seg = e.segment!
    if (e.stjernemerket) await fjernFremheving(prosjektId, seg.id)
    else if (!(await fremhevSegment(prosjektId, seg.sesjonId, seg))) return
    data.last()
    onEndret?.()
  }

  return (
    <div className="segmentbrowser">
      {!utenTittel && <h3>{t.koding.segmenterTittel}</h3>}
      <SitatFilter data={data} verdi={filter} onEndre={setFilter} />
      {data.lastet && synlige.length === 0 && <p>{t.koding.ingenSegmenter}</p>}
      <ul className="segmentbrowser__liste">
        {synlige.map((e) => (
          <SitatKortVisning
            key={e.segmentId}
            klasse="segmentkort"
            tekstKlasse="segmentkort__tekst"
            referanse={e.referanse}
            tekst={e.tekst}
            koder={e.koder}
            stjernemerket={e.stjernemerket}
            stjerneEtikett={e.stjernemerket ? t.kart.fremhevet : t.kart.fremhev}
            stjerneTittel={t.kart.fremhevHjelp}
            onStjerne={() => void veksleFremheving(e)}
            onGaTil={() => gaTilSitat(prosjektId, e.sesjonId, e.segmentId)}
            onDragStart={(ev) => {
              ev.dataTransfer.setData(SEGMENT_DRA_TYPE, JSON.stringify({ id: e.segmentId, sesjonId: e.sesjonId, tekstutdrag: e.tekst, koder: e.koder.map((k) => ({ id: k.id })) }))
              ev.dataTransfer.effectAllowed = 'copy'
            }}
          />
        ))}
      </ul>
    </div>
  )
}
