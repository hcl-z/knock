import { host } from 'nsh'

function formatArg(value: unknown): unknown {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return value
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack ?? '' }
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return String(value)
  }
}

const original: Record<string, (...args: unknown[]) => void> = {}
let forwarding = false
let installed = false

function install(level: 'log' | 'warn' | 'error') {
  const base = console[level]
  original[level] = base
  console[level] = (...args: unknown[]) => {
    base.apply(console, args)
    if (forwarding) return
    forwarding = true
    try {
      host.post('log', { level, args: args.map(formatArg) })
    } catch {
    } finally {
      forwarding = false
    }
  }
}

if (!installed && typeof console !== 'undefined') {
  try {
    if (host.available()) {
      install('log')
      install('warn')
      install('error')
      installed = true
    }
  } catch {}
}
