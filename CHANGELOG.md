# Changelog

## 0.14.1 - 2026-12-25

- Live `Log` repaired (T10.1, T10.2) and 0.14.0 deployed: 10 entries of 25. 12. have their old value and source back, three of them the name in `User`. The filter covers A to G, rows 1 to 2110. Row count and all older values equal the backup taken just before. Not known: whether the filter grows by itself beyond row 2110.

## 0.14.0 - 2026-12-25

- The log writes the name chosen in the app into `User`. The column `Kto zapísal` is gone (T10.4, Q36).
- The page's history goes by time, not by the order of rows, so sorting the `Log` tab does not disturb it (T10.3). It never shows the e-mail addresses in old rows.

## 0.13.3 - 2026-12-25

- Fixed: on a Friday the page offered the finished game until midnight. A date now disappears one hour after its start and the next Friday takes over. A changed time counts; a cancelled date counts from the usual time.
- Data remembered on the device no longer shows a finished game while the page is loading.

## 0.13.2 - 2026-12-25

- The web address of the test copy is archived for good (Q34), so pages left open from the trial cannot write there. The test sheet, its script and data stay. A future test needs a new deployment with a new address.

## 0.13.1 - 2026-12-25

- Go-live check passed (T6.2): one sign-up and one sign-off as Zimo on 12. 3. 2027, then the cell was emptied by hand. Log rows 1910 to 1912 come from this check. The manual change was logged once. Nothing else differs from the backup apart from the 6 order numbers listed in 0.13.0.

## 0.13.0 - 2026-12-25

- Go-live (T6): the page is connected to the live sheet instead of the test copy.
- The live script moved from the older Google Cloud project "Log for Volej" to the project "volejbal", which is published (Q32). `setup` ran, and the old `Code.gs` was removed; its backup is on the owner's computer.
- Checked against the backup: values, formulas, colours, fonts, conditional formatting and all 303 comments are unchanged. `setup` corrected order numbers in the notes of 6 cells (25. 12. and 1. 1.).

## 0.12.2 - 2026-12-25

- Added a privacy page, which Google requires before the sign-in can be published.
- Go-live (T6) started: backup done, installation stopped. The live script belongs to an older Google Cloud project whose consent screen is in Testing and refuses everybody. Its original manifest is being restored.

## 0.12.1 - 2026-12-25

- A damaged Google token is refused with a clear message.
- The user guide describes signing in with Google and the verification of admins.

## 0.12.0 - 2026-12-25

- Admin actions need a verified device (T8): a password set by the owner, or a Google account.
- Sign in with Google (T9): a listed account gives the name, so there is nothing to pick.
- The script asks for two more permissions: the e-mail of its owner and access to Google's public keys.

## 0.11.3 - 2026-12-25

- Added the proposal of admin verification (T8) to the plan.

## 0.11.2 - 2026-12-25

- Answers lost with a deleted column of an upcoming date are now logged.
- Version 0.11.1 was verified on the test copy, including the cottage and the protected admin tab.

## 0.11.1 - 2026-12-25

- The admin list has its own tab, `Admini`, that only the owner of the sheet can edit. First admins: Zimo and Milan B.
- Fixed the list of names staying open on a phone after a choice.
- The state no longer says "Telocvičňa je k dispozícii" when the game is in another gym.

## 0.11.0 - 2026-12-25

- Cottage weekends (T7): an admin adds two nights, everyone answers for each night.
- Added a short user guide in Slovak, docs/NAVOD.md (T6.3).

## 0.10.2 - 2026-12-25

- The repair of broken dates also ignores extra dates that were deleted earlier.
- A Friday that has only a cottage column gets its own column for the game.
- Recorded the approval of T5 to T7.

## 0.10.1 - 2026-12-25

- Fixed the repair of broken dates: with extra dates in the sheet it wrote a wrong date and moved all later Fridays. Found on the test copy.

## 0.10.0 - 2026-12-25

- Split the page into separate pages: the nearest Friday, who plays, later dates with one-tap yes or no, history, admin.
- "Who plays" also lists people who have not answered yet.
- `NEBUDE v MD` now means a game in another gym, not a cancelled one.

## 0.9.0 - 2026-12-25

- Each date shows a large, coloured state: playing, too few people, not playing, and a separate notice of another gym or time.
- Admins can set another gym together with the time. In the sheet it looks like `17:00 Karlovka`.
- The nearest Friday is always first on the page. If its column is missing, the backend adds it.
- Dates broken by a deleted column (`#REF!`) are repaired. Repairs are logged as `automaticky`.

## 0.8.0 - 2026-12-25

- Yes and no are the main answers. "Rather yes" and "rather no" are smaller, secondary buttons.
- The page is published on GitHub Pages after every change (T4), connected to the test copy only.
- Added an icon, so the page can be added to the home screen.

## 0.7.2 - 2026-12-25

- Page verified against the test copy in Chrome 154 and Edge 159. A write takes about 4 to 6 seconds.
- Shorter hint in the note field, so it fits on a phone.

## 0.7.1 - 2026-12-25

- Verified the backend on the test copy of the sheet and fixed what it showed:
  - a note at "no" or "rather no" is now part of its log entry;
  - an added date gets the same merged cells as its neighbours;
  - fewer calls to Google per write, and the page highlights the tapped answer at once.

## 0.7.0 - 2026-12-25

- Added the page (T3.1 to T3.6): name picker, nearest and further dates, notes, guests, history, admin actions.
- Added browser tests of the page against the real backend code on an in-memory sheet.

## 0.6.0 - 2026-12-25

- Added the backend (T2): reading, four answers, notes, guests, sign-up order, log, admin actions, and its tests.
- Recorded the approval of Q16 and the result of T1.3.
- Withdrew the "not signed in" explanation of the missing numbers (M1) and listed the evidence for each hypothesis.

## 0.5.1 - 2026-12-25

- Restored the references to people that 0.3.1 had removed.
- Recorded the hosting decision: GitHub Pages.

## 0.5.0 - 2026-12-25

- New proposal for the sign-up order and the log, based on comparing the sheet with its last known state.
- Corrected the cause of the missing numbers (M1).
- Added notes, guests as permanent substitutes and the rule that nothing is recoloured.

## 0.4.0 - 2026-12-25

- Added an analysis of the existing sheet script and a proposal for its modernisation.

## 0.3.1 - 2026-12-25

- Hosting comparison now assumes a public repository and real traffic; GitHub Pages is recommended.
- Documented the multiple Google accounts limitation of Apps Script pages.
- Removed personal references before publication.

## 0.3.0 - 2026-12-25

- Recorded approval of T1 to T3 and the owner's changes: four answers, last write wins, desktop browsers, cottage last.
- Rewrote the hosting comparison and corrected the Firebase limit.

## 0.2.1 - 2026-12-25

- Cottage weekends use two columns, one per night.
- Added costs and limits to the hosting comparison.

## 0.2.0 - 2026-12-25

- Recorded the owner's answers Q2 to Q5.
- Added cottage weekends and a comparison of hosting options to the design.

## 0.1.0 - 2026-12-25

- Added the design proposal and the implementation plan.
