'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome fires the event once, often before this button is on screen, so it is kept here.
let savedPrompt: InstallPromptEvent | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); savedPrompt = event as InstallPromptEvent })
}

export default function InstallApp() {
  const [installed, setInstalled] = useState(true)
  const [help, setHelp] = useState('')

  useEffect(() => {
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
    const done = () => { savedPrompt = null; setInstalled(true) }
    window.addEventListener('appinstalled', done)
    return () => window.removeEventListener('appinstalled', done)
  }, [])

  if (installed) return null

  async function install() {
    if (!savedPrompt) {
      setHelp(help ? '' : /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? 'In Safari, tap Share, then Add to Home Screen.'
        : 'Open the browser menu and choose Install app or Add to Home screen.')
      return
    }
    await savedPrompt.prompt()
    await savedPrompt.userChoice
    savedPrompt = null
  }

  return <div className="install-app">
    <button type="button" onClick={install}><Download size={15} aria-hidden="true" />Install app</button>
    {help && <p role="status" onClick={() => setHelp('')}>{help}</p>}
  </div>
}
