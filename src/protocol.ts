import type { Page } from '@inertiajs/core'
import { delay, http, type HttpHandler, type Path, type PathParams } from 'msw'

type Props = Record<string, unknown>
type PageSource = () => { component: string; url: string; props: Props }
type Errors = Record<string, string | string[]>
export type PageOptions = Partial<Omit<Page, 'component' | 'props' | 'url'>>
export type RedirectOptions = PageOptions & {
  component?: string
  props?: Props
}
export type InertiaResolver<Data = Props> = (context: {
  request: Request
  data: Data
  params: PathParams
  url: URL
}) => Response | Promise<Response>

let current: PageSource | undefined

export function setPageSource(source: PageSource): () => void {
  current = source
  return () => {
    if (current === source) current = undefined
  }
}

function source() {
  if (!current)
    throw new Error(
      'Set an initial Inertia page before using errors or redirect.',
    )
  return current()
}

function entries(values: Iterable<[string, FormDataEntryValue]>) {
  const data = new Map<string, FormDataEntryValue | FormDataEntryValue[]>()
  for (const [key, value] of values) {
    const previous = data.get(key)
    if (previous === undefined) data.set(key, value)
    else if (Array.isArray(previous)) previous.push(value)
    else data.set(key, [previous, value])
  }
  return Object.fromEntries(data)
}

async function parse(request: Request, url: URL) {
  if (!request.body) return entries(url.searchParams)
  const type = request.headers.get('content-type') ?? ''
  const copy = request.clone()
  if (type.includes('json')) return copy.json()
  if (
    type.includes('multipart/form-data') ||
    type.includes('application/x-www-form-urlencoded')
  ) {
    return entries(await copy.formData())
  }
  return copy.text()
}

// A returned Response carries its own renderer so async handlers never share request headers.
type Render = (request?: Request) => Response
const renderers = new WeakMap<Response, Render>()
function contextual(render: Render) {
  const response = render()
  renderers.set(response, render)
  return response
}

// Wayfinder form helpers submit POST with a method override. Match the
// effective verb without rewriting the original Request seen by resolvers.
function effectiveMethod(request: Request, url: URL, data: unknown) {
  if (request.method !== 'POST') return request.method
  const override =
    data && typeof data === 'object' && '_method' in data
      ? data._method
      : url.searchParams.get('_method')
  return typeof override === 'string' && /^(patch|put|delete)$/i.test(override)
    ? override.toUpperCase()
    : request.method
}

function handler(method: WayfinderRoute['method'] | 'any') {
  const match = method === 'get' || method === 'post' ? http[method] : http.all
  const verb = method.toUpperCase()
  return <Data = Props>(
    path: Path,
    resolver: InertiaResolver<Data>,
  ): HttpHandler =>
    match(path, async ({ request, params }) => {
      if (
        method !== 'any' &&
        request.method !== 'POST' &&
        request.method !== verb
      )
        return

      const url = new URL(request.url)
      const data = await parse(request, url)
      if (method !== 'any' && effectiveMethod(request, url, data) !== verb)
        return
      const response = await resolver({
        request,
        params,
        url,
        data: data as Data,
      })
      return renderers.get(response)?.(request) ?? response
    })
}

function header(request: Request | undefined, key: string) {
  return (
    request?.headers
      .get('X-Inertia-' + key)
      ?.split(',')
      .map((value) => value.trim())
      .filter(Boolean) ?? []
  )
}

function page(
  component: string,
  props: Props = {},
  url?: string,
  options: PageOptions = {},
): Response {
  return contextual((request) => {
    const address = request && new URL(request.url)
    const partial =
      request?.headers.get('X-Inertia-Partial-Component') === component
    const only = partial ? header(request, 'Partial-Data') : []
    const except = partial ? header(request, 'Partial-Except') : []
    const reset = header(request, 'Reset')
    const cached = header(request, 'Except-Once-Props')
    const meta = { ...options }
    const selected: Props = { ...props }
    if (!partial) {
      for (const key of Object.values(options.deferredProps ?? {}).flat())
        delete selected[key]
    } else {
      delete meta.deferredProps
      for (const key of Object.keys(selected)) {
        if ((only.length && !only.includes(key)) || except.includes(key))
          delete selected[key]
      }
    }
    for (const [key, once] of Object.entries(options.onceProps ?? {})) {
      if (cached.includes(key) && !only.includes(String(once.prop)))
        delete selected[once.prop]
    }
    for (const name of [
      'mergeProps',
      'prependProps',
      'deepMergeProps',
      'matchPropsOn',
    ] as const) {
      if (meta[name])
        meta[name] = meta[name].filter((path) => {
          const [prop] = path.split('.')
          return !reset.includes(prop) && Object.hasOwn(selected, prop)
        })
    }
    if (options.scrollProps) {
      const prepend =
        request?.headers.get('X-Inertia-Infinite-Scroll-Merge-Intent') ===
        'prepend'
      meta.scrollProps = {}
      for (const [key, scroll] of Object.entries(options.scrollProps)) {
        if (!Object.hasOwn(selected, key)) continue
        const clear = reset.includes(key) || scroll.reset
        meta.scrollProps[key] = { ...scroll, reset: clear }
        const path = key + '.data'
        meta.mergeProps = (meta.mergeProps ?? []).filter(
          (item) => item !== path,
        )
        meta.prependProps = (meta.prependProps ?? []).filter(
          (item) => item !== path,
        )
        if (!clear) (prepend ? meta.prependProps : meta.mergeProps).push(path)
      }
    }
    const bag = request?.headers.get('X-Inertia-Error-Bag')
    const errors = props.errors ?? {}
    selected.errors =
      bag && Object.keys(errors).length ? { [bag]: errors } : errors
    return Response.json(
      {
        version: request?.headers.get('X-Inertia-Version') ?? null,
        flash: {},
        rescuedProps: [],
        ...meta,
        component,
        props: selected,
        url: url ?? (address ? address.pathname + address.search : '/'),
      },
      { headers: { 'X-Inertia': 'true', Vary: 'X-Inertia' } },
    )
  })
}

function redirect(
  url: string,
  { component, props, ...options }: RedirectOptions = {},
) {
  if (component) return page(component, props, url, options)
  const previous = source()
  return page(
    previous.component,
    { ...previous.props, errors: {}, ...props },
    url,
    options,
  )
}

function errors(errors: Errors) {
  const previous = source()
  return page(previous.component, { ...previous.props, errors }, previous.url)
}

function validation(errors: Errors = {}) {
  return contextual((request) => {
    const only = request?.headers
      .get('Precognition-Validate-Only')
      ?.split(',')
      .map((key) => key.trim())
      .filter(Boolean)
    const selected = Object.entries(errors).filter(
      ([key]) => !only?.length || only.includes(key),
    )
    if (!selected.length)
      return new Response(null, {
        status: 204,
        headers: { Precognition: 'true', 'Precognition-Success': 'true' },
      })
    return Response.json(
      {
        message: 'The given data was invalid.',
        errors: Object.fromEntries(
          selected.map(([key, value]) => [
            key,
            Array.isArray(value) ? value : [value],
          ]),
        ),
      },
      { status: 422, headers: { Precognition: 'true' } },
    )
  })
}

type WayfinderRoute = {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  url: string
}
function route<Data = Props>(
  { method, url }: WayfinderRoute,
  resolver: InertiaResolver<Data>,
) {
  return handler(method)<Data>(url.split(/[?#]/)[0], resolver)
}

export const inertia = {
  route,
  get: handler('get'),
  post: handler('post'),
  put: handler('put'),
  patch: handler('patch'),
  delete: handler('delete'),
  any: handler('any'),
  page,
  errors,
  success: (props: Props = {}, options: PageOptions = {}) =>
    redirect(source().url, { ...options, props }),
  redirect,
  validation,
  delay,
  json: (data: unknown, init?: ResponseInit) => Response.json(data, init),
  visit: (url: string) =>
    new Response(null, { status: 409, headers: { 'X-Inertia-Redirect': url } }),
}
