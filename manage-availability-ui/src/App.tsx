import { useState } from 'react'
import { ManageAvailability } from './availability/ManageAvailability'
import { ViewAvailability } from './availability/ViewAvailability'
import './App.css'

type Page = 'home' | 'view-availability' | 'availability'

/**
 * The CTOP Setup Application's shell: its sidebar is the application's
 * navigation. View Availability (read-only, the default page) sits directly
 * above Manage Availability; each links to the other.
 */
export default function App() {
  const [page, setPage] = useState<Page>('view-availability')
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
          aria-current={page === 'view-availability' ? 'page' : undefined}
          onClick={() => setPage('view-availability')}
        >
          View Availability
        </button>
        <button
          type="button"
          aria-current={page === 'availability' ? 'page' : undefined}
          onClick={() => setPage('availability')}
        >
          Manage Availability
        </button>
      </nav>
      <div className="content">
        {page === 'view-availability' && <ViewAvailability onEdit={() => setPage('availability')} />}
        {page === 'availability' && <ManageAvailability onView={() => setPage('view-availability')} />}
        {page === 'home' && (
          <main className="manage-availability">
            <h1>Home</h1>
          </main>
        )}
      </div>
    </div>
  )
}
