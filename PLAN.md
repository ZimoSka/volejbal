# Plan

Nothing below has started. Each task needs the owner's approval first. Background: [docs/DESIGN.md](docs/DESIGN.md).

| # | Subtask | What |
|---|---|---|
| **T1 Verify the base** | T1.1 | Owner makes a copy of the sheet for testing. The live sheet is not touched until T6. |
| | T1.2 | Owner shares the code of the script already attached to the sheet (Extensions > Apps Script), so the app does not clash with it. |
| | T1.3 | Prove the riskiest link: a static page reads and writes the test copy through Apps Script, on an iPhone and an Android phone, including one signed in to several Google accounts. If it fails, use the fallback in the design. |
| **T2 Backend (Apps Script)** | T2.1 | Read: upcoming dates, status, players, guests, counts. |
| | T2.2 | Write: sign up, sign off, maybe. Uses a lock and checks that the cell has not changed since it was read. |
| | T2.3 | Guests: add and remove in the Host rows. |
| | T2.4 | Sign-up order and substitutes, including people entered by hand. |
| | T2.5 | Admin: cancel, restore, change the time, add an extra date or a cottage weekend (two columns). |
| | T2.6 | Cottage dates (`AGO`): two columns, one per night, no limit of 12. |
| | T2.7 | Tests of the parsing and ordering rules against anonymised samples of real cell values. |
| **T3 Mobile page** | T3.1 | Name picker, remembered on the phone. |
| | T3.2 | Nearest date: buttons, count, player list, substitutes. |
| | T3.3 | Further dates. |
| | T3.4 | Guests. |
| | T3.5 | Cottage card. |
| | T3.6 | Admin actions, shown only to admin names. |
| **T4 Hosting** | T4.1 | Publish the page (host: Q1) and make it addable to the home screen. |
| **T5 Trial** | T5.1 | Two or three people use it against the test copy, while others edit that copy by hand. |
| **T6 Go live** | T6.1 | Back up the live sheet. |
| | T6.2 | Point the app at the live sheet and check one sign-up and one sign-off. |
| | T6.3 | Short user guide in Slovak. |
| | T6.4 | Share the link with the group. |

## Decisions (2026-12-25)

| # | Question | Decision |
|---|---|---|
| Q2 | Does "Nezapisany FICO" take a place? | No. His attendance cannot be predicted, so he is not counted. |
| Q3 | Who are the admins? | The owner, plus people who look after the gym and attendance. They have no Google account and need none. |
| Q4 | What is "AGO"? | A cottage weekend with the same group. The number of people and of nights (one or two) matters. It uses two columns: Friday to Saturday and Saturday to Sunday. |
| Q5 | Language | Page and user guide in Slovak. Repository, code, architecture and developer documentation in English. |

## Open questions

| # | Question | Proposed answer |
|---|---|---|
| Q1 | Where will the page be hosted? The owner's server is the last resort. | Cloudflare Pages. All options: [docs/DESIGN.md](docs/DESIGN.md), section 5. |
