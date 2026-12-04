# harnessed

Contributor guide: [CONTRIBUTING.md](CONTRIBUTING.md). Gates are in its "The gate"
section; run them, don't assume them.

## Keep the website in sync

The marketing site at `docs/site/` is hand-written HTML, not generated. When a
change touches anything it shows (runners, drivers, UI frameworks, conformance
status, packages, or an API used in one of its snippets), update `docs/site/` in
the same PR. The checklist is **The website** in CONTRIBUTING.md; follow it, and
tick the Website box in the PR template.

## Plans and decisions

The feature plans are skillsaw pages: one HTML file for each plan in `docs/prd/`, and the HTML
is the source. They are on the site at https://joegaudet.com/harnessed/docs/index.html, the
knowledge base. Do not write a new plan or ADR in Markdown.

- To change a plan: edit the section of its page, add a row to its changelog, then run
  `npx @skillsaw/cli prd build <file>` and `npx @skillsaw/cli tree build`.
- A new plan: `npx @skillsaw/cli prd new <slug> --title "<Feature>" --owner "<Owner>"`, then
  give it the group `feature-plans` in `docs/tree.json`.
- A new decision: `npx @skillsaw/cli adr new <slug> --title "<Decision>" --owner "<Deciders>" --prd docs/prd/<plan folder>`.
- Do not edit `docs/prd/index.html`, `docs/index.html` or `docs/*/_assets/`: the CLI writes
  them. `docs/tree.json` places the pages in the knowledge base. Its `up` link goes to the
  Ember Workbench knowledge base.
- The pages came from the Markdown files that were in `docs/plans/`, and keep their text. A
  section that the Markdown file did not have says "Not recorded in the original plan", so
  `prd check` reports those sections.
- `prd check` reads each `{{…}}` in a page as a placeholder. Write the Ember syntax
  `{{in-element}}` as `&#123;&#123;in-element}}` in the HTML.
