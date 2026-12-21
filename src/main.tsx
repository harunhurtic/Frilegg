import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@digdir/designsystemet-css'
import '@digdir/designsystemet-css/theme'
import './tema.css'
import './index.css'
import App from './App.tsx'
import { startBakgrunnsanvendelse } from './transkribering/bakgrunn'
import './components/useInstallerApp'
import { startOppdatering } from './components/oppdatering'
import { Telefonsperre, erTelefon } from './components/Telefonsperre'

// På en telefon vises bare Telefonsperre: appen, databasen og transkriberingskøen startes ikke.
const telefon = erTelefon()
if (!telefon) startBakgrunnsanvendelse()
startOppdatering()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {telefon ? <Telefonsperre /> : <App />}
  </StrictMode>,
)
