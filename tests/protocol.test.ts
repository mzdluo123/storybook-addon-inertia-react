import assert from 'node:assert/strict'
import test from 'node:test'
import { getResponse, type HttpHandler } from 'msw'
import { inertia, setPageSource } from '../src/protocol.js'

const origin = 'http://story.test'
async function send(handler: HttpHandler, path: string, init?: RequestInit) {
  const response = await getResponse(
    [handler],
    new Request(origin + path, init),
    { baseUrl: origin },
  )
  assert.ok(response)
  return response
}

test('handlers expose query, route parameters and repeatable bodies', async () => {
  const list = inertia.get('/items/:id', ({ params, url, data }) =>
    inertia.json({ id: params.id, search: url.search, data }),
  )
  assert.deepEqual(await (await send(list, '/items/4?q=a&q=b')).json(), {
    id: '4',
    search: '?q=a&q=b',
    data: { q: ['a', 'b'] },
  })
  for (const verb of ['post', 'patch', 'put', 'delete', 'any'] as const) {
    const save = inertia[verb]<{ id: number }>(
      '/items',
      async ({ request, data }) =>
        inertia.json([data.id, await request.json()], { status: 201 }),
    )
    const response = await send(save, '/items', {
      method: verb === 'any' ? 'POST' : verb.toUpperCase(),
      headers: { 'Content-Type': 'application/json' },
      body: '{"id":5}',
    })
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), [5, { id: 5 }])
  }
})

test('form data preserves files and repeated values', async () => {
  const form = new FormData()
  form.append('label', '1')
  form.append('label', '2')
  form.append('photo', new File(['abc'], 'photo.png'))
  const save = inertia.post('/upload', ({ data }) =>
    inertia.json([data.label, (data.photo as File).name]),
  )
  assert.deepEqual(
    await (await send(save, '/upload', { method: 'POST', body: form })).json(),
    [['1', '2'], 'photo.png'],
  )
})

test('partial reload selection, deferred and once values depend on request headers', async () => {
  const list = inertia.get('/items', () =>
    inertia.page('Index', { items: [1], user: 'Ada', stats: 7 }, undefined, {
      deferredProps: { default: ['stats'] },
      onceProps: { auth: { prop: 'user' } },
      flash: { notice: 'Hi' },
    }),
  )
  const partial = { 'X-Inertia-Partial-Component': 'Index' }
  const response = await send(list, '/items?p=2', {
    headers: {
      'X-Inertia-Version': 'v1',
      'X-Inertia-Partial-Component': 'Other',
      'X-Inertia-Partial-Data': 'items',
    },
  })
  assert.equal(response.headers.get('X-Inertia'), 'true')
  assert.deepEqual(await response.json(), {
    url: '/items?p=2',
    component: 'Index',
    version: 'v1',
    props: { items: [1], user: 'Ada', errors: {} },
    deferredProps: { default: ['stats'] },
    rescuedProps: [],
    onceProps: { auth: { prop: 'user' } },
    flash: { notice: 'Hi' },
  })
  const stats = await (
    await send(list, '/items', {
      headers: { ...partial, 'X-Inertia-Partial-Data': 'stats' },
    })
  ).json()
  assert.deepEqual(stats.props, { stats: 7, errors: {} })
  assert.equal(stats.deferredProps, undefined)
  const filtered = await (
    await send(list, '/items', {
      headers: {
        ...partial,
        'X-Inertia-Partial-Except': 'stats',
        'X-Inertia-Except-Once-Props': 'auth',
      },
    })
  ).json()
  assert.deepEqual(filtered.props, { items: [1], errors: {} })
})

test('scroll intent and reset change merge metadata independently across visits', async () => {
  const list = inertia.get('/list', () =>
    inertia.page('List', { items: { data: [1] } }, undefined, {
      scrollProps: {
        items: {
          pageName: 'page',
          previousPage: 1,
          currentPage: 2,
          nextPage: 3,
          reset: false,
        },
      },
      matchPropsOn: ['items.data.id'],
      deepMergeProps: ['tags'],
    }),
  )
  const request = async (headers: Record<string, string>) =>
    (await send(list, '/list', { headers })).json()
  assert.deepEqual(
    (await request({ 'X-Inertia-Infinite-Scroll-Merge-Intent': 'prepend' }))
      .prependProps,
    ['items.data'],
  )
  const reset = await request({ 'X-Inertia-Reset': 'items,tags' })
  assert.equal(reset.scrollProps.items.reset, true)
  assert.deepEqual(reset.matchPropsOn, [])
  assert.deepEqual(reset.deepMergeProps, [])
  assert.deepEqual(reset.mergeProps, [])
  assert.deepEqual((await request({})).mergeProps, ['items.data'])
})

test('concurrent form responses keep their error bags and redirect clears errors', async (t) => {
  t.after(
    setPageSource(() => ({
      component: 'Edit',
      url: '/edit',
      props: { id: 5, errors: { old: 'invalid' } },
    })),
  )
  const save = inertia.post('/save', async () => {
    await inertia.delay(1)
    return inertia.errors({ title: 'Required' })
  })
  await Promise.all(
    ['first', 'second'].map(async (bag) => {
      const response = await send(save, '/save', {
        method: 'POST',
        headers: { 'X-Inertia-Error-Bag': bag },
      })
      assert.equal(response.status, 200)
      const page = await response.json()
      assert.equal(page.url, '/edit')
      assert.deepEqual(page.props, {
        id: 5,
        errors: { [bag]: { title: 'Required' } },
      })
    }),
  )
  const page = await inertia
    .redirect('/done', { flash: { success: true } })
    .json()
  assert.equal(page.url, '/done')
  assert.deepEqual(page.props, { id: 5, errors: {} })
  assert.deepEqual(page.flash, { success: true })
  const visit = inertia.visit('/dashboard')
  assert.equal(visit.status, 409)
  assert.equal(visit.headers.get('X-Inertia-Redirect'), '/dashboard')
})

test('Precognition validates only requested fields and emits 204 or 422', async () => {
  const check = inertia.post('/save', () =>
    inertia.validation({ title: 'Required', body: ['Missing'] }),
  )
  const validate = (field: string) =>
    send(check, '/save', {
      method: 'POST',
      headers: { Precognition: 'true', 'Precognition-Validate-Only': field },
    })
  const success = await validate('name')
  assert.equal(success.status, 204)
  assert.equal(success.headers.get('Precognition-Success'), 'true')
  const failed = await validate('title')
  assert.equal(failed.status, 422)
  assert.deepEqual((await failed.json()).errors, { title: ['Required'] })
})

test('partial validation always returns errors and stale cleanup leaves the new page intact', async () => {
  const removeOld = setPageSource(() => ({
    component: 'Old',
    url: '/old',
    props: {},
  }))
  const removeNew = setPageSource(() => ({
    component: 'Edit',
    url: '/new',
    props: { item: 3, other: 4 },
  }))
  removeOld()
  try {
    const save = inertia.post('/save', () =>
      inertia.errors({ name: 'Required' }),
    )
    const response = await send(save, '/save', {
      method: 'POST',
      headers: {
        'X-Inertia-Partial-Component': 'Edit',
        'X-Inertia-Partial-Data': 'item',
      },
    })
    const page = await response.json()
    assert.equal(page.url, '/new')
    assert.deepEqual(page.props, { item: 3, errors: { name: 'Required' } })
  } finally {
    removeNew()
  }
  assert.throws(() => inertia.errors({}), /initial Inertia page/)
})

test('handler factories isolate state and accept form encoded input', async () => {
  function factory() {
    let count = 0
    return inertia.post('/vote', ({ data }) =>
      inertia.json({ name: data.name, count: ++count }),
    )
  }
  const vote = async (handler: HttpHandler) =>
    (
      await send(handler, '/vote', {
        method: 'POST',
        body: new URLSearchParams({ name: 'Ada' }),
      })
    ).json()
  const first = factory()
  assert.deepEqual(await vote(first), { name: 'Ada', count: 1 })
  assert.equal((await vote(first)).count, 2)
  assert.equal((await vote(factory())).count, 1)
})

test('Wayfinder method and path match, with query available to the resolver', async () => {
  const action = { method: 'put', url: '/profile?tab=preferences' } as const
  const update = inertia.route(action, ({ url }) =>
    inertia.json(url.searchParams.get('tab')),
  )
  assert.equal(
    await (await send(update, action.url, { method: 'PUT' })).json(),
    'preferences',
  )
  assert.equal(
    await getResponse([update], new Request(origin + action.url), {
      baseUrl: origin,
    }),
    undefined,
  )
})

test('POST method overrides select the matching write handler and preserve request data', async () => {
  const handlers = (['post', 'patch', 'put', 'delete'] as const).map((method) =>
    inertia[method]('/draft', ({ data, request }) =>
      inertia.json({ method, value: data.value, wire: request.method }),
    ),
  )
  for (const [query, body, expected] of [
    ['?_method=PATCH', new URLSearchParams({ value: 'a' }), 'patch'],
    [
      '?_method=PATCH',
      new URLSearchParams({ _method: 'put', value: 'a' }),
      'put',
    ],
    ['', new URLSearchParams({ _method: 'DELETE', value: 'a' }), 'delete'],
    ['?_method=GET', new URLSearchParams({ value: 'a' }), 'post'],
  ] as const) {
    const response = await getResponse(
      handlers,
      new Request(origin + '/draft' + query, { method: 'POST', body }),
      { baseUrl: origin },
    )
    assert.deepEqual(await response?.json(), {
      method: expected,
      value: 'a',
      wire: 'POST',
    })
  }
})
