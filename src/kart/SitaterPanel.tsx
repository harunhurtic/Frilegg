// Flytende panel med sitatbiblioteket og de kodede utdragene, slik at man kan
// løfte utdrag til sitater og knytte dem til temaer uten å forlate lerretet.
import { useState } from 'react'
import { Tabs, Paragraph } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { Sitatbibliotek } from './Sitatbibliotek'
import { SegmentBrowser, SEGMENT_DRA_TYPE } from '../koding/SegmentBrowser'
import { fremhevSegment } from './fremhev'

interface Props {
  prosjektId: string
  versjon: number
  onEndret: () => void
}

export function SitaterPanel({ prosjektId, versjon, onEndret }: Props) {
  const [fane, setFane] = useState('sitater')
  const [over, setOver] = useState(false)
  const [lokalVersjon, setLokalVersjon] = useState(0)

  // Et kodet sitat kan dras til «Fremhevede sitater» for å fremheves.
  async function slipp(e: React.DragEvent) {
    e.preventDefault()
    setOver(false)
    const rad = e.dataTransfer.getData(SEGMENT_DRA_TYPE)
    if (!rad) return
    const seg = JSON.parse(rad) as { id: string; sesjonId: string; tekstutdrag: string; koder: { id: string }[] }
    await fremhevSegment(prosjektId, seg.sesjonId, seg)
    setLokalVersjon((v) => v + 1)
    setFane('sitater')
    onEndret()
  }

  return (
    <div className="sitaterpanel">
      <Paragraph data-size="sm">{t.lerret.sitaterPanel.hjelp}</Paragraph>
      <Tabs value={fane} onChange={setFane} data-size="sm">
        <Tabs.List>
          <Tabs.Tab
            value="sitater"
            className={over ? 'sitaterpanel__slippmal' : undefined}
            title={over ? t.kart.slippForAaFremheve : undefined}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(SEGMENT_DRA_TYPE)) {
                e.preventDefault()
                setOver(true)
              }
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => void slipp(e)}
          >
            {t.lerret.sitaterPanel.fanerSitater}
          </Tabs.Tab>
          <Tabs.Tab value="utdrag">{t.lerret.sitaterPanel.fanerUtdrag}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="sitater">
          <Sitatbibliotek prosjektId={prosjektId} versjon={versjon + lokalVersjon} onEndret={onEndret} utenTittel />
        </Tabs.Panel>
        <Tabs.Panel value="utdrag">
          <SegmentBrowser prosjektId={prosjektId} versjon={versjon} onEndret={onEndret} utenTittel />
        </Tabs.Panel>
      </Tabs>
    </div>
  )
}
