import { TERMS_VERSION } from '@melofuse/contracts'
import { StrictMode, type ReactNode } from 'react'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { TermsStatus, User } from '@/lib/api'
import { useLocaleStore } from '@/i18n/use-locale'
import { useAuthStore } from '@/stores/auth-store'

export const testUser: User = {
  id: 'user-1',
  displayName: 'Camila',
  imageUrl: null,
}

export const ACCEPTED_TERMS = { version: TERMS_VERSION, accepted: true }

export type FetchCall = { url: string; method: string; body: unknown }

type RouteHandler = (
  call: FetchCall,
  signal?: AbortSignal,
) => Response | Promise<Response>

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function ndjsonResponse(...events: unknown[]): Response {
  return new Response(
    `${events.map((event) => JSON.stringify(event)).join('\n')}\n`,
    { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } },
  )
}

export type PendingNdjsonStream = {
  response: Response
  signal?: AbortSignal
  push: (event: unknown) => void
  close: () => void
}

/**
 * An NDJSON response whose body the test controls chunk-by-chunk, so a
 * generation can be left "in flight" and later resolved or aborted on demand.
 */
export function pendingNdjsonResponse(signal?: AbortSignal): PendingNdjsonStream {
  let controller: ReadableStreamDefaultController<Uint8Array>
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })
  signal?.addEventListener('abort', () => {
    controller.error(new DOMException('Aborted', 'AbortError'))
  })
  const response = new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  })
  return {
    response,
    signal,
    push: (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
    close: () => controller.close(),
  }
}

export function stubApi(routes: Record<string, RouteHandler>) {
  const calls: FetchCall[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const call: FetchCall = {
      url: url.pathname + url.search,
      method,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    const handler = routes[`${method} ${url.pathname}`]
    if (!handler) {
      return jsonResponse(
        { statusCode: 404, code: 'NOT_FOUND', message: 'Not found' },
        404,
      )
    }
    return handler(call, init?.signal ?? undefined)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock }
}

export function setAuthState(
  user: User | null,
  isInitialized = true,
  spotifyAccess: boolean | null = null,
  reconnectRequired = false,
  terms: TermsStatus | null = ACCEPTED_TERMS,
) {
  useAuthStore.setState({
    user,
    spotifyAccess,
    reconnectRequired,
    terms,
    isInitialized,
    isLoading: !isInitialized,
  })
}

export function renderWithProviders(
  ui: ReactNode,
  { route = '/create/mix', strict = false }: { route?: string; strict?: boolean } = {},
) {
  useLocaleStore.getState().setLocale('en')
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  const router = createMemoryRouter([{ path: '*', element: ui }], {
    initialEntries: [route],
  })
  const tree = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return {
    queryClient,
    router,
    ...render(strict ? <StrictMode>{tree}</StrictMode> : tree),
  }
}
