# Plan

Approved on 2026-12-25: T1, T2 and T3, with the changes included below. T4 to T7 are not approved yet. Background: [docs/DESIGN.md](docs/DESIGN.md).

| # | Subtask | What |
|---|---|---|
| **T1 Verify the base** | T1.1 | Done: a private test copy of the sheet exists. The live sheet is not touched until T6. |
| | T1.A | Done: the existing script was read. Findings and the proposed modernisation: [docs/DESIGN.md](docs/DESIGN.md), section 6. |
| | T1.3 | Prove the riskiest link: a static page reads and writes the test copy through Apps Script, on an iPhone and an Android phone, including one signed in to several Google accounts. |
| **T2 Backend (Apps Script)** | T2.1 | Read: upcoming dates, status, players, guests, counts. |
| | T2.2 | Write: yes, rather yes, rather no, no. No protection against other people's edits: the last write wins. |
| | T2.3 | Guests: add and remove in the Host rows. |
| | T2.4 | Sign-up order and substitutes from the 13th place: modernise the existing script (N1 to N8), waiting for approval. |
| | T2.5 | Admin: cancel, restore, change the time, add an extra date. |
| | T2.6 | Tests of the parsing and ordering rules against anonymised samples of real cell values. |
| **T3 Mobile page** | T3.1 | Name picker, remembered on the phone. |
| | T3.2 | Nearest date: buttons, count, player list, substitutes. |
| | T3.3 | Further dates. |
| | T3.4 | Guests. |
| | T3.5 | Admin actions, shown only to admin names, also comfortable on a computer screen. |
| | T3.6 | Test on a phone and in Edge, Chrome and Firefox on a computer. One admin has no smartphone and an unknown browser version, so the page avoids recent browser features. |
| **T4 Hosting** | T4.1 | Publish the page (host: Q1) and make it addable to the home screen. |
| **T5 Trial** | T5.1 | Two or three people use it against the test copy, while others edit that copy by hand. |
| **T6 Go live** | T6.1 | Back up the live sheet. |
| | T6.2 | Point the app at the live sheet and check one sign-up and one sign-off. |
| | T6.3 | Short user guide in Slovak. |
| | T6.4 | Share the link with the group. |
| **T7 Cottage (`AGO`)** | T7.1 | Last and low priority, used at most twice a year: two columns, one per night, no limit of 12. |

## Decisions (2026-12-25)

| # | Question | Decision |
|---|---|---|
| Q2 | Does the regular who never signs up take a place? | No, he is not counted. |
| Q3 | Who are the admins? | The owner, plus people who look after the gym and attendance. They have no Google account and need none. |
| Q4 | What is "AGO"? | A cottage weekend with the same group. The number of people and of nights (one or two) matters. It uses two columns: Friday to Saturday and Saturday to Sunday. |
| Q5 | Language | Page and user guide in Slovak. Repository, code, architecture and developer documentation in English. |
| - | Repository visibility | Public, without player names or a link to the sheet. |

## Open questions

| # | Question | Proposed answer |
|---|---|---|
| Q1 | Where will the page be hosted? The owner is considering GitHub or Google. | GitHub Pages. See [docs/DESIGN.md](docs/DESIGN.md), section 5. |
| Q12 | Do guests take places in the same order as players? | Yes, the sheet already counts them in the total. |
| Q8 | Does "rather yes" take one of the 12 places? | No. Only a plain yes does. "Rather yes" is listed separately. |
