---
'@harnessed-ts/otel': minor
'@harnessed-ts/core': minor
---

Add `@harnessed-ts/otel`, a span recorder for tests of OpenTelemetry instrumentation. `recordSpans()` registers a global tracer provider that uses `@opentelemetry/api` only, with a context manager and an optional W3C `traceparent` propagator. Each reading (`names()`, `tree()`, `span(name)`, `attributes(name)`, `events(name)`, `status(name)`, `parent(name)`) has a `should`. `@harnessed-ts/core` exports `wrapHarness`, which gives a `should` on each method to a recorder that has no host element.
