# Storybook Addon for Inertia React

[![CI](https://github.com/mzdluo123/storybook-addon-inertia-react/actions/workflows/ci.yml/badge.svg)](https://github.com/mzdluo123/storybook-addon-inertia-react/actions/workflows/ci.yml)

Run real Inertia React pages in Storybook without a Laravel server. Submit a form, follow a link, inspect a validation error and go back through history. The addon mounts the official `App` in a fresh, same-origin preview frame and answers fetch and XMLHttpRequest calls with MSW handlers.

Tested with Storybook 11.0.7, React 19, Vite 8, Inertia 3.11, MSW 3 and Node 24. Browser checks use Chromium.

## Try the examples

```sh
git clone https://github.com/mzdluo123/storybook-addon-inertia-react.git
cd storybook-addon-inertia-react
npm ci
npm run storybook
```

Open the local URL printed by Storybook. In **Examples → Projects → List**, click **New project**, submit an empty name, then enter a name and submit again. The new record appears on the first page. Remount the story to reset its data.

| Story group | What to try |
| --- | --- |
| [Projects](stories/Projects.stories.tsx) | Search, paginate, prefetch a link, create a record and restore remembered input with Back |
| [Requests](stories/Requests.stories.tsx) | JSON 422 errors, deferred props, polling, optimistic rollback, visibility and infinite scrolling |
| [Advanced](stories/Advanced.stories.tsx) | Upload a file, validate on blur with Precognition, append and replace props |
| [Editor](stories/Editor.stories.tsx) | Pass page metadata to the layout and submit a PATCH form through POST |
| [Visits](stories/Visits.stories.tsx) | WhenMounted, instant visits, placeholder content and cached once props |
| [Integration](stories/Integration.stories.tsx) | Change Controls, inspect Actions, cancel and retry a visit, see flash data |

## Install in another project

Build a local package in this checkout with `npm ci && npm pack`. In an existing Storybook 11 React Vite project with React 19 and matching Inertia 3.11 packages, run:

```sh
npm install -D msw@^3 /path/to/storybook-addon-inertia-react-0.1.1.tgz
```

Add the package name to your existing `.storybook/main.ts`:

```ts
import type { StorybookConfig } from '@storybook/react-vite'

export default {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  addons: ['storybook-addon-inertia-react'],
} satisfies StorybookConfig
```

Keep application imports from `@inertiajs/react`. No alias, service worker, application boot script or change to production routes is required. The addon activates only for stories with `parameters.inertia`.

## Write an interactive story

```tsx
import { Form, usePage } from '@inertiajs/react'
import { inertia, type Scenario } from 'storybook-addon-inertia-react'

export default { title: 'Studio/Profile' }

function Profile() {
  const { name } = usePage<{ name: string }>().props
  return (
    <Form action="/profile" method="post">
      {({ errors, processing }) => (
        <>
          <h1>{name}</h1>
          <input name="name" aria-label="Name" />
          {errors.name && <p role="alert">{errors.name}</p>}
          <button disabled={processing}>Save</button>
        </>
      )}
    </Form>
  )
}

export const Editable = {
  render: () => <Profile />,
  parameters: {
    inertia: {
      component: 'Profile',
      url: '/profile',
      mode: 'navigate',
      props: { name: 'Ada' },
      delay: 300,
      handlers: () => [
        inertia.post('/profile', ({ data }) => {
          const name = String(data.name ?? '').trim()
          return name ? inertia.success({ name }) : inertia.errors({ name: 'Required' })
        }),
      ],
    } satisfies Scenario,
  },
}
```

## Scenario reference

| Option | Behavior |
| --- | --- |
| `mode` | Default `capture` records and cancels Inertia visits at the before event. Choose `navigate` for submissions, actual visits and reloads. Standalone HTTP requests still use handlers. |
| `component`, `url` | Initial page name and same-origin address. Defaults are `Story` and `/`. |
| `props`, `page` | Initial props and optional Inertia Page metadata, including flash, scrollProps, onceProps and rememberedState. Explicit props override page.props. Story args take precedence as render inputs. Read server state with usePage. |
| `pages` | Map destination component names to React components. The initial component resolves to the story. Unknown destinations throw a registration error. |
| `handlers` | MSW request handlers or a factory. Keep mutable scenario data inside a factory for a fresh copy per mount. |
| `deferred` | Object of deferred values. Supplies a default GET handler for the initial path. Explicit handlers take priority. Use page.deferredProps with your own handler for multiple groups. |
| `delay` | Milliseconds before each request is handled. Use await inertia.delay(ms) for individual responses. |
| `layout`, `title` | Passed to App as defaultLayout and titleCallback. The initial page inherits the static layout from the matching pages entry or the Storybook meta component. |

### Handler reference

Use `inertia.get`, `post`, `put`, `patch`, `delete` or `any` with an MSW path and a resolver. For a Wayfinder result, use `inertia.route(update(id), resolver)`. Routes match the method and path. For a POST from a generated form, the addon recognizes a PATCH, PUT or DELETE override in the `_method` field or query string. The body takes precedence. The resolver still receives the original POST request. Inspect query parameters via `url.searchParams`. Resolvers receive `{ request, params, url, data }` and return a Response or a promise. JSON, multipart, URL-encoded bodies and repeated fields are supported. Form keys retain their spelling.

- `inertia.page(component, props, url?, options?)` returns a page envelope, honoring top-level partial selection, merge/reset, error bags, deferred and once metadata. Scroll merges target the paginated data field.
- `inertia.success(props, options?)` merges props into the current page and clears errors. `inertia.errors(errors)` preserves the page and sends field errors.
- `inertia.redirect(url, { component, props, flash })` represents the final destination response. `inertia.visit(url)` sends a 409 Inertia redirect for a separate GET.
- `inertia.validation(errors?)` sends Precognition 204 or 422 results. Use `inertia.json(body, init?)` for ordinary HTTP endpoints such as useHttp.
- Native MSW handlers also work. Return a Response from every resolver. Unmatched and passthrough requests receive a local 404.

### Testing and isolation

Use `within(await getInertiaCanvas(canvasElement))` from a Storybook play function, importing `within` from `storybook/test` and `getInertiaCanvas` from the addon. Playwright can use `page.frameLocator('iframe[data-inertia]')` from a standalone Storybook preview. See [browser tests](tests/integration.spec.ts).

Each story has its own router, document, history state, timers and network interceptors. The frame runs the Storybook preview again, so keep module initialization and loaders free of side effects. The addon intercepts fetch and XHR after setup inside the frame. Browser resources, ordinary anchors, WebSockets, earlier loaders and other browsing contexts remain outside this boundary. Use synthetic data and a dedicated Storybook origin. Same-origin storage and cookies are shared. Full-page Inertia location redirects are blocked. The action log includes paths, methods and status codes, so avoid sensitive route segments.

### Verify a checkout

```sh
npm ci
npm run check
npm test
npm run build-storybook
npx playwright install chromium
npm run test:browser
npm pack --dry-run
```

The addon targets browser Storybook with the React Vite builder. The examples simulate backend behavior. Keep server-side authorization and contract tests in the application.

MIT licensed.
