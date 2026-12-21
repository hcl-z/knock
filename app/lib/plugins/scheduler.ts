export type ScheduleConcurrency = 'replace' | 'queue' | 'drop'

export type SchedulerTask = {
  id: string
  intervalMs: number
  timeoutMs: number
  concurrency?: ScheduleConcurrency
  maxFailures?: number
  canRun?: () => boolean
  run: () => Promise<{ ok: boolean }>
  cancel?: () => void
}

export type SchedulerTaskState = {
  running: boolean
  queued: boolean
  failures: number
  paused: boolean
  lastRunAt: number
}

export type SchedulerSnapshot = Record<string, SchedulerTaskState>

export type SchedulerOptions = {
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>
  clearTimer?: (handle: ReturnType<typeof setTimeout>) => void
  now?: () => number
}

export type Scheduler = {
  start(): void
  stop(): void
  tick(id: string): Promise<void>
  reset(id?: string): void
  state(): SchedulerSnapshot
  dispose(): void
}

type InternalTask = {
  task: SchedulerTask
  state: SchedulerTaskState
  timer: ReturnType<typeof setTimeout> | null
  generation: number
}

export function createScheduler(tasks: SchedulerTask[], options: SchedulerOptions = {}): Scheduler {
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle))
  const now = options.now ?? (() => Date.now())
  const internals: InternalTask[] = tasks.map((task) => ({
    task,
    state: { running: false, queued: false, failures: 0, paused: false, lastRunAt: 0 },
    timer: null,
    generation: 0,
  }))
  let started = false
  let disposed = false

  function find(id: string): InternalTask | undefined {
    return internals.find((item) => item.task.id === id)
  }

  async function execute(item: InternalTask): Promise<void> {
    if (disposed) return
    const generation = ++item.generation
    item.state.running = true
    item.state.queued = false
    item.state.lastRunAt = now()
    let ok = false
    try {
      const result = await item.task.run()
      ok = result.ok === true
    } catch {
      ok = false
    }
    if (disposed || generation !== item.generation) return
    item.state.running = false
    if (ok) {
      item.state.failures = 0
    } else {
      item.state.failures += 1
      const limit = item.task.maxFailures ?? 3
      if (item.state.failures >= limit) item.state.paused = true
    }
    if (item.state.queued && !item.state.paused) {
      item.state.queued = false
      void execute(item)
    }
  }

  async function tick(id: string): Promise<void> {
    const item = find(id)
    if (!item || disposed || item.state.paused) return
    if (item.task.canRun && !item.task.canRun()) return
    const concurrency = item.task.concurrency ?? 'drop'
    if (item.state.running) {
      if (concurrency === 'drop') return
      if (concurrency === 'queue') {
        item.state.queued = true
        return
      }
      item.generation += 1
      item.state.running = false
      item.task.cancel?.()
    }
    await execute(item)
  }

  function arm(item: InternalTask) {
    if (disposed || !started) return
    item.timer = setTimer(() => {
      item.timer = null
      if (disposed) return
      void tick(item.task.id).finally(() => arm(item))
    }, item.task.intervalMs)
  }

  return {
    start() {
      if (started || disposed) return
      started = true
      for (const item of internals) arm(item)
    },
    stop() {
      started = false
      for (const item of internals) {
        if (item.timer !== null) {
          clearTimer(item.timer)
          item.timer = null
        }
      }
    },
    tick,
    reset(id?: string) {
      for (const item of internals) {
        if (id && item.task.id !== id) continue
        item.state.failures = 0
        item.state.paused = false
      }
    },
    state() {
      const snapshot: SchedulerSnapshot = {}
      for (const item of internals) snapshot[item.task.id] = { ...item.state }
      return snapshot
    },
    dispose() {
      disposed = true
      started = false
      for (const item of internals) {
        if (item.timer !== null) {
          clearTimer(item.timer)
          item.timer = null
        }
        item.generation += 1
        item.task.cancel?.()
        item.state.running = false
        item.state.queued = false
      }
    },
  }
}
