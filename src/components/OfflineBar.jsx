import { useEffect, useState } from 'react'

// Firestore queues writes while offline and syncs them on reconnect, so the app
// keeps working — but silently. Without this, an entry made on a dead connection
// looks identical to one that saved, which is exactly the moment to be honest.
export default function OfflineBar() {
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [justReconnected, setJustReconnected] = useState(false)

  useEffect(() => {
    function goOffline() {
      setOffline(true)
      setJustReconnected(false)
    }
    function goOnline() {
      setOffline(false)
      setJustReconnected(true)
      // Long enough to notice, short enough not to nag.
      setTimeout(() => setJustReconnected(false), 3000)
    }
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    return () => {
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    }
  }, [])

  if (offline) {
    return (
      <div className="net-bar offline" role="status">
        Offline — your entries are saved here and will sync when you're back.
      </div>
    )
  }
  if (justReconnected) {
    return (
      <div className="net-bar online" role="status">
        Back online — syncing.
      </div>
    )
  }
  return null
}
