import { wrapHarness } from '@harnessed-ts/core'
import { context, propagation, trace } from '@opentelemetry/api'
import type {
  Attributes,
  Context,
  Span,
  SpanOptions,
  SpanStatus,
  Tracer,
  TracerProvider,
} from '@opentelemetry/api'
import { contextManagerFor } from './context'
import type { ContextMode } from './context'
import { w3cPropagator } from './propagator'
import { inertSpan, startRecordedSpan } from './span'
import type { RecordedEvent, RecordedSpan, Recording } from './span'

/**
 * The recorder that is active now. On `globalThis`, as the shared state of core is, so the ESM
 * copy and the CJS copy of this package see the same recorder.
 */
const SLOT = Symbol.for('harnessed.otel.v1')

interface Slot {
  active?: Recording | undefined
}

function slot(): Slot {
  const carrier = globalThis as { [SLOT]?: Slot }
  return (carrier[SLOT] ??= {})
}

type SpanCallback = (span: Span) => unknown

/**
 * The tracer that the recorder gives. It finds the active recorder at the start of each span.
 * Thus a module that gets its tracer one time records to the recorder of each test, and records
 * nothing between two recorders.
 */
function tracer(name: string, version: string | undefined): Tracer {
  const startSpan = (spanName: string, options: SpanOptions = {}, parent?: Context): Span => {
    const recording = slot().active
    if (recording === undefined) return inertSpan()
    return startRecordedSpan(
      recording,
      { name, version },
      spanName,
      options,
      parent ?? context.active(),
    )
  }
  const startActiveSpan = (spanName: string, ...rest: unknown[]): unknown => {
    const fn = rest.pop() as SpanCallback
    const [options, given] = rest as [SpanOptions?, Context?]
    const parent = given ?? context.active()
    const span = startSpan(spanName, options, parent)
    return context.with(trace.setSpan(parent, span), fn, undefined, span)
  }
  return { startSpan, startActiveSpan: startActiveSpan as Tracer['startActiveSpan'] }
}

const provider: TracerProvider = { getTracer: tracer }

export interface RecordSpansOptions {
  /**
   * Also registers the W3C Trace Context propagator, so `propagation.inject()` and
   * `propagation.extract()` write and read `traceparent` and `tracestate`. Default: false.
   */
  propagator?: boolean
  /** How the recorder keeps the active context. Default: `'auto'`. */
  context?: ContextMode
}

/** Gives each subclass a `should` on each method, when `@harnessed-ts/should` is registered. */
abstract class Recorder {
  constructor() {
    // An object that a base constructor returns is `this` for the subclass, so the private
    // fields of the subclass are on the wrapper. `ScopedHarness` of core does the same.
    return wrapHarness(this)
  }
}

/**
 * The spans that the code under test made, in the order of their start. `recordSpans()` makes it.
 *
 * Each reading is an async method, as on a harness. Thus `@harnessed-ts/should` puts a `should`
 * on it, and a check can retry:
 *
 * ```ts
 * await spans.names.should.eql(['checkout.submit'])
 * await spans.attributes('checkout.submit').should.include({ 'cart.items': 2 })
 * ```
 */
export class SpanRecorder extends Recorder {
  readonly #recording: Recording
  readonly #stop: () => void

  /** @internal Use `recordSpans()`. */
  constructor(recording: Recording, stop: () => void) {
    super()
    this.#recording = recording
    this.#stop = stop
  }

  /** The recorded spans, for a check that `should` does not have. */
  get all(): readonly RecordedSpan[] {
    return this.#recording.spans
  }

  /** The name of each span. */
  async names(): Promise<string[]> {
    return this.all.map(span => span.name)
  }

  /** Each span, or each span that has `name`. */
  async spans(name?: string): Promise<RecordedSpan[]> {
    return this.all.filter(span => name === undefined || span.name === name)
  }

  /** The only span that has `name`. It fails when there is no such span, or more than one. */
  async span(name: string): Promise<RecordedSpan> {
    const found = this.all.filter(span => span.name === name)
    if (found.length === 1) return found[0]!
    const label = JSON.stringify(name)
    throw new Error(
      found.length === 0
        ? `SpanRecorder: no span has the name ${label}. The recorded spans: ${this.all.map(span => span.name).join(', ')}`
        : `SpanRecorder: ${found.length} spans have the name ${label}. Use spans(${label})`,
    )
  }

  /** The attributes of the only span that has `name`. */
  async attributes(name: string): Promise<Attributes> {
    return (await this.span(name)).attributes
  }

  /** The events of the only span that has `name`. An exception is the event `exception`. */
  async events(name: string): Promise<RecordedEvent[]> {
    return (await this.span(name)).events
  }

  /** The status of the only span that has `name`. */
  async status(name: string): Promise<SpanStatus> {
    return (await this.span(name)).status
  }

  /** The name of the parent of the only span that has `name`. `null` when no recorded span is its parent. */
  async parent(name: string): Promise<string | null> {
    const { parentSpanId } = await this.span(name)
    return this.all.find(span => span.spanId === parentSpanId)?.name ?? null
  }

  /** The name of each span, below its parent, with two spaces for each level. */
  async tree(): Promise<string[]> {
    const ids = new Set(this.all.map(span => span.spanId))
    const lines: string[] = []
    const add = (parent: string | undefined, depth: number): void => {
      for (const span of this.all) {
        const above =
          span.parentSpanId !== undefined && ids.has(span.parentSpanId)
            ? span.parentSpanId
            : undefined
        if (above !== parent) continue
        lines.push(`${'  '.repeat(depth)}${span.name}`)
        add(span.spanId, depth + 1)
      }
    }
    add(undefined, 0)
    return lines
  }

  /** Removes the recorded spans. The recorder continues to record. */
  reset(): void {
    this.#recording.spans.length = 0
  }

  /**
   * Stops the recorder and removes what `recordSpans()` registered, so the OpenTelemetry API is a
   * no-op again. The recorder keeps its spans. A second call does nothing.
   */
  stop(): void {
    this.#stop()
  }
}

/**
 * Starts to record each span that the code makes through `@opentelemetry/api`. Registers the
 * recorder as the global tracer provider, with a context manager, so a child span gets its parent.
 * Call `stop()` after each test.
 *
 * ```ts
 * const spans = recordSpans()
 * afterEach(() => spans.stop())
 * ```
 */
export function recordSpans(options: RecordSpansOptions = {}): SpanRecorder {
  const state = slot()
  if (state.active !== undefined) {
    throw new Error('harnessed: a span recorder is already active. Call stop() on it first.')
  }
  const manager = contextManagerFor(options.context ?? 'auto')
  const undo: (() => void)[] = []
  // `false` is the answer of the API when another library registered first.
  const register = (registered: unknown, disable: () => void, what: string): void => {
    if (registered !== false) {
      undo.push(disable)
      return
    }
    for (const step of undo) step()
    throw new Error(`harnessed: OpenTelemetry already has a global ${what}`)
  }
  register(
    trace.setGlobalTracerProvider(provider),
    () => trace.disable(),
    'tracer provider. Remove it before recordSpans().',
  )
  if (manager !== undefined) {
    register(
      context.setGlobalContextManager(manager),
      () => context.disable(),
      'context manager. Remove it before recordSpans(), or use `context: false` to keep it.',
    )
  }
  if (options.propagator === true) {
    register(
      propagation.setGlobalPropagator(w3cPropagator),
      () => propagation.disable(),
      'propagator. Remove it before recordSpans().',
    )
  }
  const recording: Recording = { spans: [], nextId: 1 }
  state.active = recording
  return new SpanRecorder(recording, () => {
    if (state.active !== recording) return
    state.active = undefined
    for (const step of undo) step()
  })
}
