---
'@harnessed-ts/conformance': patch
---

The conformance case "should: without retryAssertions, an assertion checks once" uses the login view, where the late nodes never come. Before, a slow driver (Nightwatch on Firefox) could read the late nodes, and the case failed now and then.
