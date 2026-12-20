import type { ReactNode } from 'react'
import type { AvailabilityClient } from './availabilityClient'
import { AvailabilityClientContext } from './clientContext'

export function AvailabilityClientProvider({
  client,
  children,
}: {
  client: AvailabilityClient
  children: ReactNode
}) {
  return (
    <AvailabilityClientContext.Provider value={client}>
      {children}
    </AvailabilityClientContext.Provider>
  )
}
