import {
  INVALID_SPAN_CONTEXT,
  SpanKind,
  SpanStatusCode,
  TraceFlags,
  trace,
} from '@opentelemetry/api'
import type {
  Attributes,
  Context,
  Link,
  Span,
  SpanContext,
  SpanOptions,
  SpanStatus,
} from '@opentelemetry/api'

/** One event of a recorded span. */
export interface RecordedEvent {
  name: string
  attributes: Attributes
}

/** One link of a recorded span: the span that it points to. */
export interface RecordedLink {
  traceId: string
  spanId: string
  attributes: Attributes
}

/** One span that the recorder got. */
export interface RecordedSpan {
  /** The name that the code gave to `trace.getTracer()`. */
  tracer: string
  tracerVersion: string | undefined
  name: string
  /** `SpanKind.INTERNAL` when the code gives no kind. */
  kind: SpanKind
  traceId: string
  spanId: string
  /** The span id of the parent. A remote parent from a `traceparent` header counts. */
  parentSpanId: string | undefined
  attributes: Attributes
  events: RecordedEvent[]
  links: RecordedLink[]
  /** `{ code: SpanStatusCode.UNSET }` until the code sets a status. */
  status: SpanStatus
  /** True after `span.end()`. A span that ended does not change. */
  ended: boolean
}

/** The spans of one recorder, and the next id that it gives. */
export interface Recording {
  spans: RecordedSpan[]
  nextId: number
}

function recordedLink(link: Link): RecordedLink {
  return {
    traceId: link.context.traceId,
    spanId: link.context.spanId,
    attributes: { ...link.attributes },
  }
}

/** The `exception.type` and `exception.message` of an error. A string is the message. */
function exceptionAttributes(exception: unknown): Attributes {
  if (typeof exception === 'string') return { 'exception.message': exception }
  const error = exception as { name?: unknown; code?: unknown; message?: unknown }
  const attributes: Attributes = {}
  const type = error.name ?? error.code
  if (typeof type === 'string' || typeof type === 'number') {
    attributes['exception.type'] = String(type)
  }
  if (typeof error.message === 'string') attributes['exception.message'] = error.message
  return attributes
}

/** A span that writes to `record` until it ends. */
function recordingSpan(record: RecordedSpan, spanContext: SpanContext): Span {
  const span: Span = {
    spanContext: () => spanContext,
    setAttribute(key, value) {
      if (!record.ended) record.attributes[key] = value
      return span
    },
    setAttributes(attributes) {
      if (!record.ended) Object.assign(record.attributes, attributes)
      return span
    },
    addEvent(name, attributesOrTime) {
      const isAttributes =
        typeof attributesOrTime === 'object' &&
        !Array.isArray(attributesOrTime) &&
        !(attributesOrTime instanceof Date)
      if (!record.ended) {
        record.events.push({ name, attributes: isAttributes ? { ...attributesOrTime } : {} })
      }
      return span
    },
    addLink(link) {
      if (!record.ended) record.links.push(recordedLink(link))
      return span
    },
    addLinks(links) {
      if (!record.ended) record.links.push(...links.map(recordedLink))
      return span
    },
    setStatus(status) {
      if (!record.ended) record.status = { ...status }
      return span
    },
    updateName(name) {
      if (!record.ended) record.name = name
      return span
    },
    end() {
      record.ended = true
    },
    isRecording: () => !record.ended,
    recordException(exception) {
      span.addEvent('exception', exceptionAttributes(exception))
    },
  }
  return span
}

const hex = (id: number, length: number): string => id.toString(16).padStart(length, '0')

/** A span that records nothing: what the API gives when no recorder is active. */
export const inertSpan = (): Span => trace.wrapSpanContext(INVALID_SPAN_CONTEXT)

/** Starts a span in `recording`. Its parent is the span of `parent`, unless `options.root` is true. */
export function startRecordedSpan(
  recording: Recording,
  tracer: { name: string; version: string | undefined },
  name: string,
  options: SpanOptions,
  parent: Context,
): Span {
  const found = options.root === true ? undefined : trace.getSpanContext(parent)
  const from = found !== undefined && trace.isSpanContextValid(found) ? found : undefined
  const spanContext: SpanContext = {
    traceId: from?.traceId ?? hex(recording.nextId++, 32),
    spanId: hex(recording.nextId++, 16),
    traceFlags: TraceFlags.SAMPLED,
    ...(from?.traceState === undefined ? {} : { traceState: from.traceState }),
  }
  const record: RecordedSpan = {
    tracer: tracer.name,
    tracerVersion: tracer.version,
    name,
    kind: options.kind ?? SpanKind.INTERNAL,
    traceId: spanContext.traceId,
    spanId: spanContext.spanId,
    parentSpanId: from?.spanId,
    attributes: { ...options.attributes },
    events: [],
    links: (options.links ?? []).map(recordedLink),
    status: { code: SpanStatusCode.UNSET },
    ended: false,
  }
  recording.spans.push(record)
  return recordingSpan(record, spanContext)
}
