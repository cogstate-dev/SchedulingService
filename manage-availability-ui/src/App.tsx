import { useState } from 'react'
import { AvailabilityScreen } from './availability/AvailabilityScreen'
import './App.css'

type Page = 'home' | 'availability'

/**
 * The CTOP Setup Application's shell: its sidebar is the application's
 * navigation. The Availability screen (read-only with inline edit) is the
 * default page.
 */
export default function App() {
  const [page, setPage] = useState<Page>('availability')
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">CTOP Setup</div>
        <button
          type="button"
          aria-current={page === 'home' ? 'page' : undefined}
          onClick={() => setPage('home')}
        >
          Home
        </button>
        <button
          type="button"
          aria-current={page === 'availability' ? 'page' : undefined}
          onClick={() => setPage('availability')}
        >
          Availability
        </button>
      </nav>
      <div className="content">
        {page === 'availability' && <AvailabilityScreen />}
        {page === 'home' && (
          <main className="manage-availability">
            <h1>Home</h1>
          </main>
        )}
      </div>
    </div>
  )
}
