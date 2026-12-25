# volejbal

Mobile sign-up page for a Friday volleyball group, built on top of the Google Sheet the group already uses.
The sheet stays the only source of attendance data and can still be edited by hand.

**Status:** the backend is written and tested locally. The page comes next.

- [docs/DESIGN.md](docs/DESIGN.md): how the sheet works today and the proposed app
- [PLAN.md](PLAN.md): tasks and open questions
- [CHANGELOG.md](CHANGELOG.md)
- `apps-script/`: the backend, attached to the sheet. Run `setup` once after installing it.
- `tests/`: run with `node --test tests/*.test.js` (Node 22, no dependencies)

The repository contains no passwords, e-mail addresses or sheet ID. The admin list lives in the `app` tab of the sheet.
