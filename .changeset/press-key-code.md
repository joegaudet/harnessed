---
'@harnessed-ts/ember': patch
---

`press()` under the Ember driver now sets `code` on each key event, as a browser does on a US keyboard: `KeyA` for `a`, `Digit7` for `7`, `Space`, `Slash`, `ShiftLeft` for `Shift`, and the key name for a named key such as `ArrowRight` or `Enter`. Since 0.12 the driver built its own key events with `key` only, so an app that matched a shortcut on `event.code` did not see the key.
