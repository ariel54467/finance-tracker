import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Download, Share, Smartphone, X } from 'lucide-react'

const InstallContext = createContext({})

// Listen across routes. Chrome can offer installation while the user is
// signing in, long before the Settings page is opened.
export function InstallProvider({ children }) {
  const [prompt, setPrompt] = useState(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const mode = window.matchMedia('(display-mode: standalone)')
    function onInstalled() {
      setInstalled(true)
      setPrompt(null)
    }
    function onOffer(event) {
      event.preventDefault()
      setPrompt(event)
    }
    if (mode.matches || navigator.standalone) onInstalled()
    window.addEventListener('beforeinstallprompt', onOffer)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    // A browser offer can only be used once, including after cancellation.
    setPrompt(null)
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
  }

  return (
    <InstallContext.Provider value={{ installed, install: prompt ? install : null }}>
      {children}
    </InstallContext.Provider>
  )
}

export default function InstallApp() {
  const { installed, install } = useContext(InstallContext)
  const dialog = useRef(null)
  const [failed, setFailed] = useState(false)
  if (installed) return null

  const device = globalThis.navigator
  const ios = /iPhone|iPad|iPod/i.test(device?.userAgent) ||
    (device?.platform === 'MacIntel' && device.maxTouchPoints > 1)
  const android = /Android/i.test(device?.userAgent)
  const desktop = !ios && !android
  const mobileInstall = !desktop && install

  async function requestInstall() {
    setFailed(false)
    try {
      await install()
    } catch {
      setFailed(true)
      if (!dialog.current?.open) dialog.current?.showModal()
    }
  }

  return (
    <>
      <button
        type="button"
        className="install-link"
        onClick={mobileInstall ? requestInstall : () => dialog.current.showModal()}
      >
        <Smartphone size={17} /> {desktop ? 'Get the phone app' : 'Install app'}
      </button>
      <dialog className="install-dialog" ref={dialog} aria-labelledby="install-title">
        <div className="install-head">
          <img src="/favicon.svg" width="38" height="38" alt="" />
          <h2 id="install-title">Install FinanceTracker</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current.close()}>
            <X size={20} />
          </button>
        </div>
        {desktop && (
          <div className="phone-qr">
            <img width="166" height="166" src="/phone-qr.png" alt="Scan to open FinanceTracker on your phone" />
            <p>Scan with your phone’s camera or open{' '}
              <a href="https://financetracker-56832.web.app/">financetracker-56832.web.app</a>.
            </p>
          </div>
        )}
        {failed && <p role="alert">Use your browser menu to install the app.</p>}
        {!android && (
          <section>
            <h3>iPhone or iPad</h3>
            <p>Open this page in Safari. Tap <Share size={16} /> <b>Share</b>, then <b>Add to Home Screen</b>.
              Turn on <b>Open as Web App</b> if shown and tap <b>Add</b>.</p>
          </section>
        )}
        {!ios && (
          <section>
            <h3>Android</h3>
            <p>Open this page in Chrome. Tap <b>⋮</b>, choose <b>Install and create shortcut</b> or <b>Add to Home screen</b>,
              then tap <b>Install</b>.</p>
          </section>
        )}
        <p className="install-note">Open the Finance icon and sign in with the same account to see your records.</p>
        {install && (
          <button className="btn btn-primary btn-block" type="button" onClick={requestInstall}>
            <Download size={18} /> Install on this device
          </button>
        )}
      </dialog>
    </>
  )
}
