import type { BrowserContext, Page } from '@playwright/test'

/**
 * Caption overlay for the demo video: a fixed banner (bone text on ink, 18 px) driven by window.__caption(text)
 * and a permanent small badge top right. Injected with addInitScript so it survives navigations.
 */
const SCRIPT = `
(() => {
  const mount = () => {
    if (document.getElementById('__pck_caption')) return
    const phone = Math.min(innerWidth, 1024) < 640
    const banner = document.createElement('div')
    banner.id = '__pck_caption'
    banner.setAttribute('style', [
      'position:fixed', 'left:12px', 'right:12px', phone ? 'top:34px' : 'bottom:14px', 'z-index:2147483646',
      'padding:12px 16px', 'border-radius:12px', 'background:#0B0A09', 'color:#F4F1EA',
      'border:1px solid rgba(244,241,234,.18)', 'font:500 18px/1.35 Inter Tight,system-ui,sans-serif',
      'text-align:center', 'pointer-events:none', 'display:none',
    ].join(';'))
    const badge = document.createElement('div')
    badge.id = '__pck_badge'
    badge.textContent = 'Simulated wallet (localnet)'
    badge.setAttribute('style', [
      'position:fixed', 'top:' + (phone ? '6px' : '10px'), 'right:' + (phone ? '8px' : '12px'), 'z-index:2147483647',
      'padding:3px 9px', 'border-radius:999px', 'background:#0B0A09', 'color:#FFB067',
      'border:1px solid rgba(255,106,31,.55)', 'font:600 11px/1.3 JetBrains Mono,ui-monospace,monospace',
      'letter-spacing:.04em', 'pointer-events:none',
    ].join(';'))
    document.documentElement.append(banner, badge)
  }
  window.__caption = (text) => {
    mount()
    const b = document.getElementById('__pck_caption')
    b.textContent = text || ''
    b.style.display = text ? 'block' : 'none'
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount)
  else mount()
})()
`

export async function installCaptions(context: BrowserContext): Promise<void> {
  await context.addInitScript(SCRIPT)
}

export async function caption(page: Page, text: string): Promise<void> {
  await page.evaluate((t) => (window as unknown as { __caption: (s: string) => void }).__caption(t), text)
}
