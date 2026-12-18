// Sitatbibliotek: filtrerbar liste over alle sitater i prosjektet,
// på tema, deltaker og stjernemerking. Filtrering på deltakerattributt er
// utsatt.
import { Select } from '@digdir/designsystemet-react'
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { hentSitaterForProsjekt, type SitatMedKontekst } from '../data/sitat-repo'
import { hentTemaer } from '../data/tema-repo'
import { hentGrupper, hentDeltakere } from '../data/deltaker-repo'
import { SitatKort } from './SitatKort'
import type { Deltaker, Tema } from '../domain/types'

interface SitatbibliotekProps {
  prosjektId: string
  versjon: number
  onEndret: () => void
  utenTittel?: boolean
}

export function Sitatbibliotek({ prosjektId, versjon, onEndret, utenTittel }: SitatbibliotekProps) {
  const [sitater, setSitater] = useState<SitatMedKontekst[]>([])
  const [temaer, setTemaer] = useState<Tema[]>([])
  const [deltakere, setDeltakere] = useState<Deltaker[]>([])
  const [temaFilter, setTemaFilter] = useState('')
  const [deltakerFilter, setDeltakerFilter] = useState('')
  const [grupper, setGrupper] = useState<string[]>([])
  const [valgtGruppe, setGruppeFilter] = useState('')
  // Er gruppen ikke lenger i bruk (siste deltaker ble tatt ut av den), gjelder ikke filteret lenger.
  const gruppeFilter = grupper.includes(valgtGruppe) ? valgtGruppe : ''

  function lastInn() {
    hentSitaterForProsjekt(prosjektId).then(setSitater)
    hentTemaer(prosjektId).then(setTemaer)
    hentDeltakere(prosjektId).then(setDeltakere)
    hentGrupper(prosjektId).then(setGrupper)
  }

  useEffect(lastInn, [prosjektId, versjon])

  const filtrert = sitater.filter((s) => {
    if (temaFilter && !s.temaer.some((tema) => tema.id === temaFilter)) return false
    if (deltakerFilter && s.deltakerKode !== deltakerFilter) return false
    if (gruppeFilter && s.gruppe !== gruppeFilter) return false
    // Her vises bare de fremhevede sitatene; fremhev og fjern fremhevingen med stjernen.
    if (!s.stjernemerket) return false
    return true
  })

  return (
    <div className="sitatbibliotek">
      {!utenTittel && <h3>{t.kart.sitatbibliotekTittel}</h3>}
      <div className="sitatbibliotek__filter">
        <label>
          {t.kart.filtrerTema}
          <Select value={temaFilter} onChange={(e) => setTemaFilter(e.target.value)}>
            <option value="">{t.koding.filtrerAlle}</option>
            {temaer.map((tema) => (
              <option key={tema.id} value={tema.id}>
                {tema.navn}
              </option>
            ))}
          </Select>
        </label>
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
      </div>

      {filtrert.length === 0 && <p>{t.kart.ingenSitater}</p>}
      <ul className="sitatbibliotek__liste">
        {filtrert.map((sitat) => (
          <SitatKort
            key={sitat.id}
            prosjektId={prosjektId}
            sitat={sitat}
            onEndret={() => {
              lastInn()
              onEndret()
            }}
          />
        ))}
      </ul>
    </div>
  )
}
