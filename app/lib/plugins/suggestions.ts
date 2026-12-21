export type Suggestion = {
  id: string
  title: string
  subtitle?: string
  payload?: unknown
}

export type SuggestRequest = {
  query: string
  page: number
  limit: number
  signal: AbortSignal
}

export type SuggestResult = {
  items: Suggestion[]
  hasMore?: boolean
}

export type SuggestProvider = (request: SuggestRequest) => Promise<SuggestResult>

export type SuggestState = {
  query: string
  items: Suggestion[]
  page: number
  hasMore: boolean
  loading: boolean
  error: string | null
}

export type SuggestControllerOptions = {
  throttleMs?: number
  limit?: number
  onState?: (state: SuggestState) => void
}

export type SuggestController = {
  state(): SuggestState
  update(query: string): void
  loadMore(): void
  cancel(): void
  dispose(): void
}

export function createSuggestController(provider: SuggestProvider, options: SuggestControllerOptions = {}): SuggestController {
  const throttleMs = options.throttleMs ?? 120
  const limit = options.limit ?? 10
  let current: SuggestState = { query: '', items: [], page: 0, hasMore: false, loading: false, error: null }
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingQuery = ''
  let controller: AbortController | null = null
  let token = 0
  let disposed = false

  function emit(patch: Partial<SuggestState>) {
    if (disposed) return
    current = { ...current, ...patch }
    options.onState?.(current)
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function abortCurrent() {
    if (controller) {
      controller.abort()
      controller = null
    }
  }

  function run(query: string, page: number) {
    clearTimer()
    abortCurrent()
    const myToken = ++token
    const myController = new AbortController()
    controller = myController
    emit({ loading: true, error: null, query, ...(page === 0 ? { items: [], page: 0, hasMore: false } : {}) })
    let request: Promise<SuggestResult>
    try {
      request = provider({ query, page, limit, signal: myController.signal })
    } catch (error) {
      request = Promise.reject(error)
    }
    request
      .then((result) => {
        if (disposed || myToken !== token || myController.signal.aborted) return
        const items = page === 0 ? result.items : [...current.items, ...result.items]
        controller = null
        emit({ items, page, hasMore: result.hasMore === true, loading: false })
      })
      .catch((error: unknown) => {
        if (disposed || myToken !== token || myController.signal.aborted) return
        controller = null
        emit({ loading: false, error: error instanceof Error ? error.message : String(error) })
      })
  }

  return {
    state() {
      return current
    },
    update(query: string) {
      pendingQuery = query
      clearTimer()
      if (throttleMs <= 0) {
        run(query, 0)
        return
      }
      timer = setTimeout(() => {
        timer = null
        run(pendingQuery, 0)
      }, throttleMs)
    },
    loadMore() {
      if (current.loading || !current.hasMore) return
      run(current.query, current.page + 1)
    },
    cancel() {
      clearTimer()
      abortCurrent()
      token += 1
      emit({ loading: false })
    },
    dispose() {
      disposed = true
      clearTimer()
      abortCurrent()
      token += 1
    },
  }
}
