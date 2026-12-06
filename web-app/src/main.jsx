import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/newsreader'
import App from './App.jsx'
import { WorkbenchProvider } from './contexts/WorkbenchContext.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import PetWindow from './components/pet/PetWindow.jsx'
import PetPanelWindow from './components/pet/PetPanelWindow.jsx'
import './index.css'

const searchParams = new URLSearchParams(window.location.search)
const isPetWindow = searchParams.get('pet') === '1'
const isPetPanelWindow = isPetWindow && searchParams.get('panel') === '1'
if (isPetWindow) document.documentElement.dataset.petWindow = 'true'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <WorkbenchProvider>
          {isPetWindow ? (isPetPanelWindow ? <PetPanelWindow /> : <PetWindow />) : <App />}
        </WorkbenchProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
