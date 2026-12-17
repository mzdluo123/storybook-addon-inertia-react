/** Wait for the isolated application's React commit before querying it in play. */
export async function getInertiaCanvas(
  canvas: HTMLElement,
  timeout = 10000,
): Promise<HTMLElement> {
  const frame = canvas.querySelector<HTMLIFrameElement>('iframe[data-inertia]')
  if (!frame) throw new Error('Expected an Inertia story iframe')
  const until = Date.now() + timeout
  while (Date.now() < until) {
    const root = frame.contentDocument?.querySelector<HTMLElement>(
      '[data-inertia-ready]',
    )
    if (root) return root
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('Inertia story failed to mount within ' + timeout + 'ms')
}
