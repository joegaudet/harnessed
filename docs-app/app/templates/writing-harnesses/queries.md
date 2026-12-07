# Queries

A query is a descriptor (a scope chain plus a selector). It does not hold a resolved node. The query looks up
nothing until you call a method. So you can declare a field before its component has rendered.

| Group        | Members                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Interactions | `click` `fill` `clear` `check` `uncheck` `selectOption` `hover` `focus` `blur` `press` `upload`     |
| Observations | `text` `inputValue` `attribute` `isVisible` `isEnabled` `isChecked` `selectedOptions` `boundingBox` |
| Waiting      | `waitFor(state, { timeout })`                                                                       |
| Lists        | `count` `isAbsent` `nth` `first` `last` `each` `map` `filter` `texts`                               |

`upload(files)` takes a `File` or a `File[]`, on an `<input type="file">` or its `<label>`. It
replaces the selection. `boundingBox()` resolves to `{ x, y, width, height }` in CSS pixels,
relative to the top-level viewport. So a harness can answer a layout question with numbers, for
example a page's width at a zoom level. Both are strict single-target operations (guarantees 12
and 13).

Every method takes an optional `{ timeout }`. `waitFor('visible')` resolves once the target is on
screen and visible. `waitFor('hidden')` resolves once the target is hidden or gone, and an absent
target counts as hidden. Both reject at once in two cases, because waiting does not change either
case. The target matches more than one node (guarantee 2), or the driver cannot enter its frame.
Otherwise, they reject when the timeout runs out.

Those two are the only states. A state joins `WaitState` only when every driver honours it with the
same meaning. So a runner's own state (for example Playwright's `attached`) never leaks into a
harness.
