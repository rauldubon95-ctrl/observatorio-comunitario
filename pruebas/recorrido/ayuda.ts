import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

export { cuenta, sql, totp } from '../base/ayuda.ts'

export async function sinBarreras(pagina: Page) {
  const r = await new AxeBuilder({ page: pagina }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
}

/** Falla la prueba si la página intenta algo que la política de seguridad bloquea o si se rompe. */
export function vigilar(pagina: Page, problemas: string[]) {
  pagina.on('pageerror', (e) => problemas.push(e.message))
  pagina.on('console', (m) => { if (/Content.Security.Policy|Refused to/i.test(m.text())) problemas.push(m.text()) })
}
