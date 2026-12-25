# volejbal

Mobile sign-up page for a Friday volleyball group, built on top of the Google Sheet the group already uses.
The sheet stays the only source of attendance data and can still be edited by hand.

**Status:** trial version, connected to a test copy of the sheet: https://zimoska.github.io/volejbal/

- [docs/DESIGN.md](docs/DESIGN.md): how the sheet works today and the proposed app
- [docs/NAVOD.md](docs/NAVOD.md): user guide, in Slovak
- [PLAN.md](PLAN.md): tasks and open questions
- [CHANGELOG.md](CHANGELOG.md)
- `apps-script/`: the backend, attached to the sheet. Run `setup` once after installing it.
- `web/`: the page, plain files without a build step. `node tests/dev-server.js` runs it on made-up data.
- `tests/`: run with `node --test tests/*.test.js` (Node 22; the page tests need Playwright and are skipped without it)

The repository contains no passwords, e-mail addresses or sheet ID. The admin list lives in the protected `Admini` tab of the sheet.
