import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AvailabilityClientProvider } from './availability/AvailabilityClientProvider'
import { createMockAvailabilityClient } from './availability/mockAvailabilityClient'
import './index.css'

// Open the app with ?mockSaveFail=1 to make the mock reject saves.
const failSaves = new URLSearchParams(window.location.search).has('mockSaveFail')
const client = createMockAvailabilityClient({ failSaves })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AvailabilityClientProvider client={client}>
      <App />
    </AvailabilityClientProvider>
  </StrictMode>,
)
