import { useEffect, useState } from 'react'

type HealthResponse = {
  status: string
  app: string
}

const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:8000'

function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((res) => res.json())
      .then((data: HealthResponse) => setHealth(data))
      .catch(() => setError('Could not reach the DriftLess API'))
  }, [])

  return (
    <main style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>DriftLess</h1>
      <p>Layered configuration standards for NetApp ONTAP / Dell OneFS.</p>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {health && (
        <p>
          API status: <strong>{health.status}</strong>
        </p>
      )}
    </main>
  )
}

export default App
