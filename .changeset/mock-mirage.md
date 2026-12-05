---
'@harnessed-ts/mock': minor
---

Add `@harnessed-ts/mock/mirage`: `mirage(env, server)` layers harnessed handlers over a Mirage server's routes, falling through to Mirage before the unhandled-request policy, and `serialize(server, model)` answers in Mirage's payload shape. `miragejs` is an optional peer dependency.
