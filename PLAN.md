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
| | T2.5 | Admin: cancel, restore, change the time, add an extra date. |
| | T2.6 | Tests of the parsing and ordering rules against anonymised samples of real cell values. |
| **T3 Mobile page** | T3.1 | Name picker, remembered on the phone. |
| | T3.2 | Nearest date: buttons, count, player list, substitutes. |
| | T3.3 | Further dates. |
| | T3.4 | Guests. |
| | T3.5 | Admin actions, shown only to admin names. |
| **T4 Hosting** | T4.1 | Publish the page (depends on Q1) and make it addable to the home screen. |
| **T5 Trial** | T5.1 | Two or three people use it against the test copy, while others edit that copy by hand. |
| **T6 Go live** | T6.1 | Back up the live sheet. |
| | T6.2 | Point the app at the live sheet and check one sign-up and one sign-off. |
| | T6.3 | Share the link with the group. |

## Open questions

| # | Question | Proposed answer |
|---|---|---|
| Q1 | Where will the page be hosted? | GitHub Pages. On the free plan this needs a public repository. Alternative: the owner's own server, with the repository kept private. |
| Q2 | Does the regular player in the row "Nezapisany FICO" take one of the 12 places? | Yes, when that row contains 1. The 12th person signed up is then already a substitute. |
| Q3 | Which two or three names are admins? | None proposed. |
| Q4 | What does "AGO" in the time row mean? | Unknown. Until answered, show the text as it is and do not allow sign-up in the app. |
| Q5 | Which language should the page use? | Slovak, because the players are Slovak speakers. |
