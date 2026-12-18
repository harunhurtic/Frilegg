// Detaljer om én kode: definisjon, hvilke utdrag som har den, og redigering
// og sletting — i et flytende panel ved siden av lerretet.
import { useEffect, useState } from 'react'
import { Button, Paragraph, Heading, Tag } from '@digdir/designsystemet-react'
import { PencilIcon } from '@navikt/aksel-icons'
import { medDeltakerInfo } from '../domain/tagger'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOppdaterKodeKommando, type KodeInput } from '../core/kode-kommandoer'
import { hentSegmenterForProsjekt, type SegmentMedKontekst } from '../data/segment-repo'
import { hentKodeForekomster } from '../data/kode-repo'
import { KodeSkjema } from '../koding/Kodebok'
import type { Kode } from '../domain/types'

interface Props {
  prosjektId: string
  kode: Kode
  versjon: number
  onEndret: () => void
}

function tilInput(kode: Kode): KodeInput {
  return {
    navn: kode.navn,
    definisjon: kode.definisjon,
    inklusjonskriterier: kode.inklusjonskriterier,
    eksklusjonskriterier: kode.eksklusjonskriterier,
    farge: kode.farge,
    ikon: kode.ikon,
    eksempel: kode.eksempel,
  }
}

export function KodeInspektor({ prosjektId, kode, versjon, onEndret }: Props) {
  const [segmenter, setSegmenter] = useState<SegmentMedKontekst[]>([])
  const [perDeltaker, setPerDeltaker] = useState<Record<string, number>>({})
  const [redigerer, setRedigerer] = useState(false)
  const [input, setInput] = useState<KodeInput>(tilInput(kode))

  useEffect(() => {
    hentSegmenterForProsjekt(prosjektId, { kodeId: kode.id }).then(setSegmenter)
    hentKodeForekomster(prosjektId).then((m) => setPerDeltaker(m.get(kode.id)?.perDeltaker ?? {}))
  }, [prosjektId, kode.id, versjon])

  async function lagre() {
    if (!input.navn.trim()) return
    await hentKommandoBehandler().utfor(byggOppdaterKodeKommando(prosjektId, kode, input))
    setRedigerer(false)
    onEndret()
  }

  return (
    <div className="inspektor">
      {redigerer ? (
        <KodeSkjema input={input} setInput={setInput} onLagre={() => void lagre()} onAvbryt={() => { setInput(tilInput(kode)); setRedigerer(false) }} />
      ) : (
        <>
          <Heading level={3} data-size="2xs">
            {t.lerret.inspektor.definisjon}
          </Heading>
          <Paragraph data-size="sm">{kode.definisjon || t.lerret.inspektor.ingenDefinisjon}</Paragraph>
          {Object.keys(perDeltaker).length > 0 && (
            <div className="inspektor__tagger">
              {Object.entries(perDeltaker).map(([d, n]) => (
                <Tag key={d} data-size="sm" data-color="neutral">
                  {d}: {n}
                </Tag>
              ))}
            </div>
          )}
          <div className="inspektor__handlinger">
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setRedigerer(true)}>
              <PencilIcon aria-hidden="true" />
              {t.lerret.inspektor.redigerIKodeboken}
            </Button>
          </div>

          <Heading level={3} data-size="2xs">
            {t.lerret.inspektor.utdragTittel}
          </Heading>
          {segmenter.length === 0 && <Paragraph data-size="sm">{t.lerret.inspektor.ingenUtdrag}</Paragraph>}
          <ul className="inspektor__utdrag">
            {segmenter.map((s) => (
              <li key={s.id}>
                <blockquote>«{s.tekstutdrag}»</blockquote>
                <cite>{medDeltakerInfo(s.deltakerKoder.join(', '), s.gruppe, s.tagger)}</cite>
              </li>
            ))}
          </ul>
        </>
      )}

    </div>
  )
}
