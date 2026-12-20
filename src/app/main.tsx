import './polyfill'
import { createRoot } from 'react-dom/client'
import { consumeCallback } from '../lib/deeplink'
import { maybeRegisterMwa } from '../shared/mwa'
import { App } from './App'
import { APP_NAME } from './env'
import './app.css'

// A static host that answered /phantom-callback with public/404.html left the path here (see README).
try {
  const saved = sessionStorage.getItem('pck-spa-redirect')
  if (saved) {
    sessionStorage.removeItem('pck-spa-redirect')
    history.replaceState(null, '', saved)
  }
} catch {
  /* storage can be blocked */
}

// Read Phantom's reply (if any) before React renders, then strip the URL.
const boot = consumeCallback()

void maybeRegisterMwa(APP_NAME)

createRoot(document.getElementById('root') as HTMLElement).render(<App boot={boot} />)
