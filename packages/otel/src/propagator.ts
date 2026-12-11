import { trace } from '@opentelemetry/api'
import type { TextMapPropagator, TraceState } from '@opentelemetry/api'

const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/

/** A `tracestate` header as a list of entries. `createTraceState` is not in each API 1.x version. */
function traceState(entries: readonly (readonly [string, string])[]): TraceState {
  const without = (key: string) => entries.filter(([name]) => name !== key)
  return {
    get: key => entries.find(([name]) => name === key)?.[1],
    set: (key, value) => traceState([[key, value], ...without(key)]),
    unset: key => traceState(without(key)),
    serialize: () => entries.map(([key, value]) => `${key}=${value}`).join(','),
  }
}

function parseTraceState(header: string): TraceState {
  const entries: [string, string][] = []
  for (const member of header.split(',')) {
    const at = member.indexOf('=')
    if (at > 0) entries.push([member.slice(0, at).trim(), member.slice(at + 1).trim()])
  }
  return traceState(entries)
}

/** The `traceparent` header of a span: version `00`, with the sampled flag. */
export function traceparentOf(span: { traceId: string; spanId: string }): string {
  return `00-${span.traceId}-${span.spanId}-01`
}

/**
 * W3C Trace Context: reads and writes the `traceparent` and `tracestate` headers, as the
 * propagator of an SDK does. It reads version `00` only, and ignores a header that is not valid.
 * https://www.w3.org/TR/trace-context/
 */
export const w3cPropagator: TextMapPropagator = {
  inject(active, carrier, setter) {
    const spanContext = trace.getSpanContext(active)
    if (spanContext === undefined || !trace.isSpanContextValid(spanContext)) return
    const flags = spanContext.traceFlags.toString(16).padStart(2, '0')
    setter.set(carrier, 'traceparent', `00-${spanContext.traceId}-${spanContext.spanId}-${flags}`)
    const state = spanContext.traceState?.serialize()
    if (state !== undefined && state !== '') setter.set(carrier, 'tracestate', state)
  },
  extract(active, carrier, getter) {
    const header = getter.get(carrier, 'traceparent')
    const match = TRACEPARENT.exec(typeof header === 'string' ? header : '')
    if (match === null) return active
    const state = getter.get(carrier, 'tracestate')
    const spanContext = {
      traceId: match[1]!,
      spanId: match[2]!,
      traceFlags: Number.parseInt(match[3]!, 16),
      isRemote: true,
      ...(typeof state === 'string' ? { traceState: parseTraceState(state) } : {}),
    }
    return trace.isSpanContextValid(spanContext)
      ? trace.setSpanContext(active, spanContext)
      : active
  },
  fields: () => ['traceparent', 'tracestate'],
}
