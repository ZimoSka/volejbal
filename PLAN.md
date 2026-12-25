# Plan

Approved on 2026-12-25: T1, T2 and T3, with the changes included below. T4 to T7 were approved later the same day. The owner sends the link to the testers once the app is ready for real use (T5); T6 follows after their trial. Background: [docs/DESIGN.md](docs/DESIGN.md).

| # | Subtask | What |
|---|---|---|
| **T1 Verify the base** | T1.1 | Done: a private test copy of the sheet exists. The live sheet is not touched until T6. |
| | T1.A | Done: existing script read, proposal for order and log approved (Q16): [docs/DESIGN.md](docs/DESIGN.md), section 6. |
| | T1.3 | Done: reading and writing through a public Apps Script address works without a Google sign-in, from Chrome and Edge, in about 1.5 to 3 seconds. Firefox, phones and a browser with several Google accounts are left for T3.7. |
| **T2 Backend (Apps Script)** | T2.1 | Read: upcoming dates, status, players, guests, counts. |
| | T2.2 | Write: yes, rather yes, rather no, no. No protection against other people's edits: the last write wins. |
| | T2.3 | Guests with a name and who added them. Always substitutes, listed after all players. |
| | T2.4 | Sign-up order in the backend, for the app and the sheet alike (R1 to R6). |
| | T2.5 | Log of all changes from the app and the sheet, with old and new value. |
| | T2.6 | Notes at an answer. |
| | T2.7 | Admin: cancel, restore, change the time, add an extra date. |
| | T2.8 | Tests of the parsing and ordering rules against anonymised samples of real cell values. |
| **T3 Mobile page** | T3.1 | Name picker, remembered on the phone. |
| | T3.2 | Nearest date: four answers with an optional note, count, player list with notes, substitutes. |
| | T3.3 | Further dates. |
| | T3.4 | Guests. |
| | T3.5 | "História": who signed up or changed something, and when. |
| | T3.6 | Admin actions, shown only to admin names, also comfortable on a computer screen. |
| | T3.7 | Test on a phone and in Edge, Chrome and Firefox on a computer. One admin has no smartphone and an unknown browser version, so the page avoids recent browser features. Done in Chrome and Edge, also at phone width. Left: Firefox, and a real phone, which needs T4. |
| **T4 Hosting** | T4.1 | Publish the page on GitHub Pages and make it addable to the home screen. |
| **T5 Trial** | T5.1 | Two or three people use it against the test copy, while others edit that copy by hand. |
| **T6 Go live** | T6.1 | Back up the live sheet. |
| | T6.2 | Point the app at the live sheet and check one sign-up and one sign-off. |
| | T6.3 | Short user guide in Slovak. |
| | T6.4 | Share the link with the group. |
| **T7 Cottage (`AGO`)** | T7.1 | Last and low priority, used at most twice a year: two columns, one per night, no limit of 12. |
| **T8 Admin verification** (approved, before T6) | T8.1 | The backend decides who is an admin. Every admin action needs a key; the chosen name alone is not enough. |
| | T8.2 | Replaced by T9. |
| | T8.3 | Other admins enter a password. Several wrong attempts lock the entry for a while. |
| | T8.4 | The owner sets and cancels passwords on the Admin page. Only a salted hash is stored, in the script's private properties, never in the sheet or the repository. |
| | T8.5 | Tests, deployment to the test copy, check on a phone. |
| **T9 Sign in with Google** (approved, before T6) | T9.1 | A free Google Cloud project in the owner's account. Its sign-in screen shows the owner's e-mail as the contact (Q27, agreed). |
| | T9.2 | A sign-in button next to the list of names. |
| | T9.3 | A private table of accounts, edited by the owner on the Admin page. |
| | T9.4 | People without a Google account pick a name as before. |
| | T9.5 | An admin with a listed account needs no password. |
| **T10 Repair of the log** (approved, Q35 and Q36) | T10.1 | Back up `Log` and return the added values to their rows. Sorting with a filter on columns A to E had separated 10 rows. |
| | T10.2 | Extend the filter to all columns. |
| | T10.3 | History on the page goes by time, not by the order of rows. |
| | T10.4 | The name from the app goes into `User`; `Kto zapísal` is removed. |

T1 to T4, T6.1, T6.3 and T7 to T9 are done. The owner ordered the go-live (T6) without waiting for the trial (T5). The page is connected to the live sheet. One sign-up and one sign-off were checked there (T6.2). Left: sharing the link (T6.4), which the owner does.

## Decisions (2026-12-25)

| # | Question | Decision |
|---|---|---|
| Q1 | Where will the page be hosted? | GitHub Pages. |
| Q2 | Does "Nezapisany FICO" take a place? | No. His attendance cannot be predicted, so he is not counted. |
| Q3 | Who are the admins? | The owner, plus people who look after the gym and attendance. They have no Google account and need none. |
| Q4 | What is "AGO"? | A cottage weekend with the same group. The number of people and of nights (one or two) matters. It uses two columns: Friday to Saturday and Saturday to Sunday. |
| Q5 | Language | Page and user guide in Slovak. Repository, code, architecture and developer documentation in English. |
| Q8 | Does "rather yes" take a place? | Yes. |
| Q11 | Repository | Public, the same repository with its history. |
| Q12 | Guests | Always substitutes, as if they signed up last. |
| Q16 | Order, log, notes and formatting (docs/DESIGN.md, sections 4 and 6) | Approved. |
| Q17 | Publish the page (T4), connected to the test copy only? | Yes. |
| Q18 | Install Firefox on the owner's computer for a test? | No. Firefox stays untested. |
| Q19 | Does the page work on the owner's phone? | Yes. |
| Q20 | What does `NEBUDE v MD` mean? | Not in the gym in Mlynská Dolina. The game was played in another gym. |
| Q23 | Verification of admins (T8) | Approved. |
| Q24 | Remember the device? | Yes. |
| Q25 | E-mails outside the shared sheet? | Yes, in the script's private storage. |
| Q26 | Sign in with Google (T9) instead of T8.2? | Yes. |
| Q32 | Move the live script from the Cloud project "Log for Volej" to "volejbal"? | Yes. The old project is in Testing and refused the owner's consent. |
| Q34 | Switch off the web address of the test copy for good? | Yes. The test sheet and its data stay. |
| - | Pages | Four topics on separate pages: the nearest Friday with sign-up; names; later dates with one-tap yes or no; admin of dates and places. |
| - | Nearest Friday | Always shown and always has a column. If there is no game, it says so. |
| - | Answers | Yes and no are equal and prominent. "Rather yes" and "rather no" are exceptional and must look secondary. |
| - | Formatting | The sheet's conditional formatting stays, and nothing is recoloured. |
| - | Sheet | Some people will keep using only the sheet, so everything works on top of it. |
