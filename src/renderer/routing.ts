/** The window kinds the renderer bundle can show, one per `index.html#/<route>`. */
export const windowRoutes = [
  'control',
  'display',
  'settings',
  'editor',
  'shortcuts',
  'logs',
] as const
export type WindowRoute = (typeof windowRoutes)[number]

/** Reads the window route from `location.hash` (`#/control` → `control`). */
export function routeFromHash(hash: string): WindowRoute | undefined {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/, 1)[0] ?? ''
  return windowRoutes.find((route) => route === name)
}
