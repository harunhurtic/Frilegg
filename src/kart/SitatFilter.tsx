// Filtrene over sitatlistene (felles for «Fremhevede sitater» og «Kodede sitater»): tema, kode, deltaker og gruppe.
import { Select } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import type { SitatData, SitatFilterVerdi } from './sitat-data'

interface Props {
  data: SitatData
  verdi: SitatFilterVerdi
  onEndre: (verdi: SitatFilterVerdi) => void
}

export function SitatFilter({ data, verdi, onEndre }: Props) {
  const gruppe = data.grupper.includes(verdi.gruppe) ? verdi.gruppe : ''
  return (
    <div className="sitatbibliotek__filter">
      <label>
        {t.kart.filtrerTema}
        <Select value={verdi.tema} onChange={(e) => onEndre({ ...verdi, tema: e.target.value })}>
          <option value="">{t.koding.filtrerAlle}</option>
          {data.temaer.map((tema) => (
            <option key={tema.id} value={tema.id}>
              {tema.navn}
            </option>
          ))}
        </Select>
      </label>
      <label>
        {t.koding.filtrerKode}
        <Select value={verdi.kode} onChange={(e) => onEndre({ ...verdi, kode: e.target.value })}>
          <option value="">{t.koding.filtrerAlle}</option>
          {data.koder.map((k) => (
            <option key={k.id} value={k.id}>
              {k.navn}
            </option>
          ))}
        </Select>
      </label>
      <label>
        {t.koding.filtrerDeltaker}
        <Select value={verdi.deltaker} onChange={(e) => onEndre({ ...verdi, deltaker: e.target.value })}>
          <option value="">{t.koding.filtrerAlle}</option>
          {data.deltakere.map((d) => (
            <option key={d.id} value={d.kode}>
              {d.kode}
            </option>
          ))}
        </Select>
      </label>
      {data.grupper.length > 0 && (
        <label>
          {t.grupper.tittel}
          <Select value={gruppe} onChange={(e) => onEndre({ ...verdi, gruppe: e.target.value })}>
            <option value="">{t.grupper.alle}</option>
            {data.grupper.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </label>
      )}
    </div>
  )
}
