import { ROOT_CONTEXT } from '@opentelemetry/api'
import type { Context, ContextManager } from '@opentelemetry/api'

/** The part of `AsyncLocalStorage` of `node:async_hooks` that the context manager uses. */
interface Storage {
  getStore(): Context | undefined
  run<R>(store: Context, callback: () => R): R
  disable(): void
}

interface NodeProcess {
  getBuiltinModule?: (id: string) => { AsyncLocalStorage?: new () => Storage } | undefined
}

/**
 * `AsyncLocalStorage`, when the runtime has it. `process.getBuiltinModule` is in Node 22.3 and
 * later. This file imports no Node module, so a bundler for the browser can read it.
 */
function asyncLocalStorage(): Storage | undefined {
  const node = (globalThis as { process?: NodeProcess }).process
  const AsyncLocalStorage = node?.getBuiltinModule?.('node:async_hooks')?.AsyncLocalStorage
  return AsyncLocalStorage === undefined ? undefined : new AsyncLocalStorage()
}

/** A context manager on `storage`, or on a stack of synchronous calls when there is none. */
function contextManager(storage: Storage | undefined): ContextManager {
  let current = ROOT_CONTEXT
  const manager: ContextManager = {
    active: () => (storage === undefined ? current : (storage.getStore() ?? ROOT_CONTEXT)),
    with(active, fn, thisArg, ...args) {
      if (storage !== undefined) return storage.run(active, () => fn.call(thisArg, ...args))
      const before = current
      current = active
      try {
        return fn.call(thisArg, ...args)
      } finally {
        current = before
      }
    },
    bind<T>(active: Context, target: T): T {
      if (typeof target !== 'function') return target
      const call = target as unknown as (this: unknown, ...args: unknown[]) => unknown
      const bound = function (this: unknown, ...args: unknown[]): unknown {
        return manager.with(active, () => call.apply(this, args))
      }
      return bound as unknown as T
    },
    enable: () => manager,
    disable() {
      storage?.disable()
      current = ROOT_CONTEXT
      return manager
    },
  }
  return manager
}

/**
 * How the recorder keeps the active context:
 *
 * - `'auto'`: across each `await`, with `AsyncLocalStorage`, in Node. In a runtime that has no
 *   `AsyncLocalStorage`, such as a browser, the same as `'stack'`.
 * - `'stack'`: for the synchronous part of each `context.with()` call only.
 * - `false`: no context manager. A span gets a parent only from a context that the code passes.
 */
export type ContextMode = 'auto' | 'stack' | false

export function contextManagerFor(mode: ContextMode): ContextManager | undefined {
  if (mode === false) return undefined
  return contextManager(mode === 'auto' ? asyncLocalStorage() : undefined)
}
