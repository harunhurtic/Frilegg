// Filtrerbar liste over kodede utdrag på tvers av prosjektets sesjoner.
// Filtrering på deltakerattributt er utsatt.
import { KodeTagg } from '../components/KodeMerke'
import { medDeltakerInfo } from '../domain/tagger'
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { hentSegmenterForProsjekt, type SegmentMedKontekst } from '../data/segment-repo'
import { hentKoder } from '../data/kode-repo'
import { hentDeltakere, hentGrupper } from '../data/deltaker-repo'
import { hentFremhevedeSegmentIder } from '../data/sitat-repo'
import { fjernFremheving, fremhevSegment } from '../kart/fremhev'
import type { Deltaker, Kode } from '../domain/types'
import { Button, Select } from '@digdir/designsystemet-react'
import { ArrowRightIcon, StarFillIcon, StarIcon } from '@navikt/aksel-icons'
import { gaTilSitat } from '../kart/ga-til-sitat'

/** Typen på det som dras fra et kodet sitat til «Fremhevede sitater». */
export const SEGMENT_DRA_TYPE = 'application/x-frilegg-segment'

interface SegmentBrowserProps {
  prosjektId: string
  versjon?: number
  onEndret?: () => void
  utenTittel?: boolean
}

export function SegmentBrowser({ prosjektId, versjon, onEndret, utenTittel }: SegmentBrowserProps) {
  const [koder, setKoder] = useState<Kode[]>([])
  const [deltakere, setDeltakere] = useState<Deltaker[]>([])
  const [segmenter, setSegmenter] = useState<SegmentMedKontekst[] | null>(null)
  const [kodeFilter, setKodeFilter] = useState('')
  const [deltakerFilter, setDeltakerFilter] = useState('')
  const [grupper, setGrupper] = useState<string[]>([])
  const [valgtGruppe, setGruppeFilter] = useState('')
  // Er gruppen ikke lenger i bruk (siste deltaker ble tatt ut av den), gjelder ikke filteret lenger.
  const gruppeFilter = grupper.includes(valgtGruppe) ? valgtGruppe : ''
  const [harSitat, setHarSitat] = useState<Set<string>>(new Set())

  useEffect(() => {
    hentKoder(prosjektId).then(setKoder)
    hentDeltakere(prosjektId).then(setDeltakere)
    hentGrupper(prosjektId).then(setGrupper)
  }, [prosjektId, versjon])

  useEffect(() => {
    hentSegmenterForProsjekt(prosjektId, {
      kodeId: kodeFilter || undefined,
      deltakerKode: deltakerFilter || undefined,
    }).then((rader) => {
      setSegmenter(rader)
      hentFremhevedeSegmentIder(prosjektId).then(setHarSitat)
    })
  }, [prosjektId, kodeFilter, deltakerFilter, versjon])

  async function veksleFremheving(seg: SegmentMedKontekst) {
    if (harSitat.has(seg.id)) {
      await fjernFremheving(prosjektId, seg.id)
      setHarSitat((forrige) => {
        const ny = new Set(forrige)
        ny.delete(seg.id)
        return ny
      })
    } else if (await fremhevSegment(prosjektId, seg.sesjonId, seg)) {
      setHarSitat((forrige) => new Set(forrige).add(seg.id))
    }
    onEndret?.()
  }

  return (
    <div className="segmentbrowser">
      {!utenTittel && <h3>{t.koding.segmenterTittel}</h3>}
      <div className="segmentbrowser__filter">
        <label>
          {t.koding.filtrerKode}
          <Select value={kodeFilter} onChange={(e) => setKodeFilter(e.target.value)}>
            <option value="">{t.koding.filtrerAlle}</option>
            {koder.map((k) => (
              <option key={k.id} value={k.id}>
                {k.navn}
              </option>
            ))}
          </Select>
        </label>
        {grupper.length > 0 && (
          <label>
            {t.grupper.tittel}
            <Select value={gruppeFilter} onChange={(e) => setGruppeFilter(e.target.value)}>
              <option value="">{t.grupper.alle}</option>
              {grupper.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </label>
        )}
        <label>
          {t.koding.filtrerDeltaker}
          <Select value={deltakerFilter} onChange={(e) => setDeltakerFilter(e.target.value)}>
            <option value="">{t.koding.filtrerAlle}</option>
            {deltakere.map((d) => (
              <option key={d.id} value={d.kode}>
                {d.kode}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {segmenter?.length === 0 && <p>{t.koding.ingenSegmenter}</p>}
      <ul className="segmentbrowser__liste">
        {segmenter?.filter((seg) => !gruppeFilter || seg.gruppe === gruppeFilter).map((seg) => (
          <li
            key={seg.id}
            className="segmentkort"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(SEGMENT_DRA_TYPE, JSON.stringify({ id: seg.id, sesjonId: seg.sesjonId, tekstutdrag: seg.tekstutdrag, koder: seg.koder.map((k) => ({ id: k.id })) }))
              e.dataTransfer.effectAllowed = 'copy'
            }}
          >
            <p className="segmentkort__tekst">«{seg.tekstutdrag}»</p>
            <div className="segmentkort__meta">
              <span>{medDeltakerInfo(seg.deltakerKoder.join(', '), seg.gruppe, seg.tagger)}</span>
              {seg.koder.map((k) => (
                <KodeTagg key={k.id} farge={k.farge} navn={k.navn} />
              ))}
              <Button
                type="button"
                variant={harSitat.has(seg.id) ? 'primary' : 'secondary'}
                data-color="brand2"
                data-size="sm"
                aria-pressed={harSitat.has(seg.id)}
                title={t.kart.fremhevHjelp}
                onClick={() => void veksleFremheving(seg)}
              >
                {harSitat.has(seg.id) ? <StarFillIcon aria-hidden="true" /> : <StarIcon aria-hidden="true" />}
                {harSitat.has(seg.id) ? t.kart.fremhevet : t.kart.fremhev}
              </Button>
              <Button type="button" variant="secondary" data-size="sm" onClick={() => gaTilSitat(prosjektId, seg.sesjonId, seg.id)}>
                <ArrowRightIcon aria-hidden="true" />
                {t.kart.gaTilSitat}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
