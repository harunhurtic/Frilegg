// Et tema på lerretet: navn (dobbeltklikk for å endre), kodene som hører til
// som merkelapper (med «×» for å ta dem ut), tellinger og eventuelt sitatene
// direkte på kortet.
import { useState } from 'react'
import { KodeMerke } from '../../components/KodeMerke'
import { Button, Tag } from '@digdir/designsystemet-react'
import { XMarkIcon, HexagonGridIcon, ChevronDownIcon, ChevronUpIcon } from '@navikt/aksel-icons'
import { t } from '../../i18n'
import { VisIkon } from '../../components/ikonvalg'
import { RedigerNavn } from '../../components/RedigerNavn'
import { formaterSitatReferanse } from '../kart-modell'
import type { SitatMedKontekst } from '../../data/sitat-repo'
import type { SegmentMedKontekst } from '../../data/segment-repo'
import { UtdragListe } from './UtdragListe'
import { medDeltakerInfo } from '../../domain/tagger'

import type { Kode, Tema } from '../../domain/types'

interface Props {
  tema: Tema
  overordnet: Tema | null
  koder: Kode[]
  antallUtdrag: number
  antallNotater: number
  sitater: SitatMedKontekst[]
  utdrag: SegmentMedKontekst[]
  redigerNavn: boolean
  dropMal: boolean
  onNyttNavn: (navn: string) => void
  onAvbrytNavn: () => void
  onFjernKode: (kode: Kode) => void
}

export function TemaNode({ tema, overordnet, koder, antallUtdrag, antallNotater, sitater, utdrag, redigerNavn, dropMal, onNyttNavn, onAvbrytNavn, onFjernKode }: Props) {
  const [visSitater, setVisSitater] = useState(false)
  // Kortet viser de fremhevede sitatene (de som er valgt ut til rapporten).
  const fremhevede = sitater.filter((s) => s.stjernemerket)

  return (
    <div className={`temanode${dropMal ? ' temanode--dropmal' : ''}${tema.farge ? ' temanode--farge' : ''}`} style={tema.farge ? { ['--temafarge' as string]: tema.farge } : undefined}>
      <div className="temanode__topp">
        <span className="temanode__ikon" aria-hidden="true">
          <VisIkon ikon={tema.ikon} reserve={<HexagonGridIcon aria-hidden="true" />} />
        </span>
        {redigerNavn ? (
          <RedigerNavn kompakt avbrytVedKlikkUtenfor tillatUendret startverdi={tema.navn} etikett={t.kart.temaNavn} onLagre={onNyttNavn} onAvbryt={onAvbrytNavn} />
        ) : (
          <strong className="temanode__navn">{tema.navn}</strong>
        )}
        {!redigerNavn && (
          <Tag data-size="sm" data-color="info" className="temanode__status">
            {t.koding.temaStatus[tema.status]}
          </Tag>
        )}
      </div>
      {overordnet && <p className="temanode__under">{t.lerret.temaKort.underTema(overordnet.navn)}</p>}

      <ul className="temanode__koder" aria-label={t.kart.koderITema}>
        {koder.length === 0 && <li className="temanode__tom">{t.lerret.temaKort.ingenKoder}</li>}
        {koder.map((kode) => (
          <li key={kode.id} className="temanode__kode" style={{ ['--kodefarge' as string]: kode.farge }}>
            <KodeMerke farge={kode.farge} ikon={kode.ikon} />
            {kode.navn}
            <button type="button" data-ikke-dra className="temanode__fjern" aria-label={t.lerret.handlinger.taUtAvTema(kode.navn)} onClick={() => onFjernKode(kode)}>
              <XMarkIcon aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <div className="temanode__meta">
        <Tag data-size="sm" data-color="neutral">
          {t.lerret.temaKort.utdrag(antallUtdrag)}
        </Tag>
        {fremhevede.length > 0 && (
          <Tag data-size="sm" data-color="neutral">
            {t.lerret.temaKort.sitater(fremhevede.length)}
          </Tag>
        )}
        {antallNotater > 0 && (
          <Tag data-size="sm" data-color="neutral">
            {t.lerret.temaKort.notater(antallNotater)}
          </Tag>
        )}
      </div>

      <UtdragListe utdrag={utdrag} forstevisning={1} />

      {fremhevede.length > 0 && (
        <>
          <Button type="button" variant="tertiary" data-size="sm" data-ikke-dra onClick={() => setVisSitater((v) => !v)} aria-expanded={visSitater}>
            {visSitater ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}
            {visSitater ? t.lerret.temaKort.skjulSitater : t.lerret.temaKort.visSitater(fremhevede.length)}
          </Button>
          {visSitater && (
            <ul className="temanode__sitater">
              {fremhevede.map((s) => (
                <li key={s.id}>
                  <blockquote>«{s.renskeTekst || s.tekst}»</blockquote>
                  <cite>{medDeltakerInfo(formaterSitatReferanse(s.taler, s.startSekund, s.harTid), s.gruppe, s.tagger)}</cite>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
