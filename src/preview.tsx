import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useLayoutEffect,
  useMemo,
  type ComponentType,
} from 'react'
import type { ResolvedComponent } from '@inertiajs/react'
import type { Decorator } from '@storybook/react-vite'
import { action } from 'storybook/actions'
import { Runtime, type Scenario } from './runtime.js'
import { intercept } from './network.js'

type Args = Record<string, unknown>
interface Bridge extends HTMLIFrameElement {
  inertiaReport?: (name: string, detail: unknown) => void
  inertiaArgs?: Args
}
const frameURL = new URL(location.href)
const isolated =
  frameURL.searchParams.has('inertia-child') &&
  window.frameElement?.hasAttribute('data-inertia')
function Shell({ id, args }: { id: string; args: Args }) {
  const ref = useRef<Bridge>(null)
  const src = new URL(frameURL)
  src.search = new URLSearchParams({
    id,
    viewMode: 'story',
    'inertia-child': '1',
    autoplay: 'false',
  }).toString()
  useLayoutEffect(() => {
    const el = ref.current!
    el.inertiaReport = (name, detail) => action('inertia:' + name)(detail)
    el.inertiaArgs = args
    el.contentWindow?.dispatchEvent(new Event('inertia-args'))
  }, [args])
  return (
    <iframe
      ref={ref}
      data-inertia=""
      title={id}
      src={src.href}
      style={{ display: 'block', width: '100%', height: '100vh', border: 0 }}
    />
  )
}

type RenderState = { Story: ComponentType<{ args: Args }>; args: Args }
const RenderContext = createContext<RenderState | null>(null)
function StoryPage(props: Args) {
  const { Story, args } = useContext(RenderContext)!
  return <Story args={{ ...props, ...args }} />
}
function Child({
  scenario,
  component,
  Story,
}: {
  scenario: Scenario
  component?: ResolvedComponent
  Story: ComponentType<{ args: Args }>
}) {
  // Inertia reads layout metadata from the component it mounts. Storybook
  // wraps the original page, so retain its layout on a stable per-story proxy.
  const name = scenario.component ?? scenario.page?.component ?? 'Story'
  const pageComponent: ResolvedComponent | undefined =
    scenario.pages?.[name] ?? component
  const layout = pageComponent?.layout
  const Page = useMemo(
    () => Object.assign((props: Args) => <StoryPage {...props} />, { layout }),
    [layout],
  )
  const frame = window.frameElement as Bridge
  const [args, setArgs] = useState(() => frame.inertiaArgs ?? {})
  const [ready, setReady] = useState(false)
  const report = useMemo(
    () => (name: string, detail: unknown) => {
      // Router events can contain credentials and unserializable callbacks.
      if (name === 'unhandled' || name === 'response')
        frame.inertiaReport?.(name, detail)
      else {
        const visit = (detail as { visit?: { url?: URL; method?: string } })
          ?.visit
        frame.inertiaReport?.(name, {
          component: scenario.component,
          path: visit?.url?.pathname ?? location.pathname,
          method: visit?.method,
        })
      }
    },
    [scenario],
  )
  useEffect(() => {
    const stop = intercept(scenario, report)
    const update = () => setArgs(frame.inertiaArgs ?? {})
    window.addEventListener('inertia-args', update)
    setReady(true)
    return () => {
      stop()
      window.removeEventListener('inertia-args', update)
    }
  }, [scenario, report])
  return ready ? (
    <RenderContext.Provider value={{ Story, args }}>
      <Runtime scenario={scenario} report={report} Story={Page} />
    </RenderContext.Provider>
  ) : null
}

export const decorators: Decorator[] = [
  (Story, context) => {
    const scenario = context.parameters.inertia as Scenario | undefined
    if (!scenario) return <Story />
    return isolated ? (
      <Child scenario={scenario} component={context.component} Story={Story} />
    ) : (
      <Shell key={context.id} id={context.id} args={context.args} />
    )
  },
]
