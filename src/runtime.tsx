import type { Page } from '@inertiajs/core'
import { App, router } from '@inertiajs/react'
import type { RequestHandler } from 'msw'
import {
  type ComponentProps,
  type ComponentType,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { setPageSource } from './protocol.js'

type AppProps = ComponentProps<typeof App>

export interface Scenario {
  component?: string
  url?: string
  props?: Record<string, unknown>
  page?: Partial<Page>
  deferred?: Record<string, unknown>
  mode?: 'capture' | 'navigate'
  pages?: Record<string, ComponentType<any>>
  handlers?: RequestHandler[] | (() => RequestHandler[])
  delay?: number
  title?: AppProps['titleCallback']
  layout?: AppProps['defaultLayout']
}

interface RuntimeProps {
  scenario: Scenario
  Story: ComponentType<any>
  report: (name: string, detail: unknown) => void
}

function initialPage({
  page,
  component,
  url,
  props,
  deferred,
}: Scenario): Page {
  const location = new URL(url ?? page?.url ?? '/', window.location.origin)
  if (location.origin !== window.location.origin) {
    throw new Error('An Inertia story requires a same-origin URL.')
  }

  return {
    version: null,
    flash: {},
    rescuedProps: [],
    rememberedState: {},
    ...page,
    ...(deferred && {
      deferredProps: { ...page?.deferredProps, story: Object.keys(deferred) },
    }),
    component: component ?? page?.component ?? 'Story',
    url: location.pathname + location.search + location.hash,
    props: { errors: {}, ...page?.props, ...props },
  }
}

const events = [
  'before',
  'start',
  'progress',
  'beforeUpdate',
  'navigate',
  'clientVisit',
  'success',
  'error',
  'finish',
  'flash',
  'prefetching',
  'prefetched',
  'httpException',
  'networkError',
  'location',
  'live',
] as const

// App initializes Inertia's singleton router once. Each story owns a fresh frame.
export function Runtime({ scenario, Story, report }: RuntimeProps) {
  const [page] = useState(() => initialPage(scenario))
  const [ready, setReady] = useState(false)

  const current = useRef(page)
  useLayoutEffect(() => {
    const clearPageSource = setPageSource(() => current.current)
    const remove = events.map((name) =>
      router.on(name, (event) => {
        if ('page' in event.detail && event.detail.page) {
          current.current = event.detail.page
        }
        report(name, event.detail)
        if (
          name === 'location' ||
          (name === 'before' && scenario.mode !== 'navigate')
        ) {
          event.preventDefault()
        }
      }),
    )

    return () => {
      clearPageSource()
      remove.forEach((unsubscribe) => unsubscribe())
    }
  }, [report, scenario.mode])

  useLayoutEffect(() => {
    // Seed useRemember before any page component reads from the history store.
    window.history.replaceState({ page }, '', page.url)
    let active = true
    void router.decryptHistory().then(() => {
      if (active) setReady(true)
    })
    return () => {
      active = false
    }
  }, [page])

  if (!ready) return null

  return (
    <div data-inertia-ready="">
      <App
        initialPage={page}
        initialComponent={Story}
        resolveComponent={(name) => {
          if (name === page.component) return Story
          if (scenario.pages && Object.hasOwn(scenario.pages, name)) {
            return scenario.pages[name]!
          }
          throw new Error(
            `Register Inertia component "${name}" in scenario.pages.`,
          )
        }}
        titleCallback={scenario.title}
        defaultLayout={scenario.layout}
      />
    </div>
  )
}
