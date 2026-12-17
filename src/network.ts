import { BatchInterceptor } from '@mswjs/interceptors'
import browser from '@mswjs/interceptors/presets/browser'
import { getResponse, delay, isPassthroughResponse } from 'msw'
import { inertia } from './protocol.js'
import type { Scenario } from './runtime.js'

// Only patch the story's own JS realm. No worker registration, shared scope or
// requests to an application server when a scenario forgets a handler.
export function intercept(
  scenario: Scenario,
  report: (name: string, detail: unknown) => void,
) {
  const handlers =
    typeof scenario.handlers === 'function'
      ? scenario.handlers()
      : (scenario.handlers ?? [])
  const fallback = scenario.deferred
    ? [
        inertia.get(
          new URL(scenario.url ?? scenario.page?.url ?? '/', location.origin)
            .pathname,
          () => inertia.success(scenario.deferred),
        ),
      ]
    : []
  const transport = new BatchInterceptor({
    name: 'inertia-story',
    interceptors: [...browser],
  })
  transport.on('request', async ({ request, controller }) => {
    const url = new URL(request.url)
    const info = { method: request.method, path: url.pathname }
    if (scenario.delay) await delay(scenario.delay)
    const response = await getResponse([...handlers, ...fallback], request)
    if (!response || isPassthroughResponse(response)) {
      report('unhandled', info)
      controller.respondWith(
        Response.json(
          { message: 'No scenario handler', ...info },
          { status: 404 },
        ),
      )
      return
    }
    report('response', { ...info, status: response.status })
    controller.respondWith(response)
  })
  transport.apply()
  return () => transport.dispose()
}
