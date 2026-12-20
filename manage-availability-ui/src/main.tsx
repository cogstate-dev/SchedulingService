import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AvailabilityClientProvider } from './availability/AvailabilityClientProvider'
import { createHttpAvailabilityClient } from './availability/httpAvailabilityClient'
import './index.css'

// Talks to the SchedulingService through relative /api paths (Vite proxies them in development).
// The mock client stays available for component tests and the View Availability prototype.
const client = createHttpAvailabilityClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AvailabilityClientProvider client={client}>
      <App />
    </AvailabilityClientProvider>
  </StrictMode>,
)
