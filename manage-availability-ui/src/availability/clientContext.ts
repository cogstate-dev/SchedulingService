import { createContext, useContext } from 'react'
import type { AvailabilityClient } from './availabilityClient'

export const AvailabilityClientContext = createContext<AvailabilityClient | null>(null)

export function useAvailabilityClient(): AvailabilityClient {
  const client = useContext(AvailabilityClientContext)
  if (!client) {
    throw new Error('useAvailabilityClient requires an AvailabilityClientProvider')
  }
  return client
}
