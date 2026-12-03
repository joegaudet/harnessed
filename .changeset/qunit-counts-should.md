---
'@harnessed-ts/core': minor
'@harnessed-ts/should': minor
'@harnessed-ts/qunit': minor
---

`install(QUnit)` from `@harnessed-ts/qunit` now counts each passed `.should` check as an assertion of the running test. Before this change, an ember-qunit test that had only `.should` checks failed with "Expected at least one assertion". A failed `.should` check still throws, as before. A test that sets its own count with `assert.expect(n)` keeps that count, so its `.should` checks do not count.

Core has two new exports for runner adapters: `registerAssertionReporter(report)` sets the function that gets each passed `.should` check, and `reportPassed(passed)` gives a check to it.
