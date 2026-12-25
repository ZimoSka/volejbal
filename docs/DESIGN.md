# Design proposal

Based on a read-only look at the live sheet on 2026-12-25. Items marked *(assumption)* are not confirmed.

## 1. How the sheet works today

| Part | Finding |
|---|---|
| Columns | One per date from D onwards, 7 days apart, already prepared until 2028-03-24. Extra columns exist: 2026-06-19 and 2026-10-16 each appear twice. |
| Row 4 | Start time, or free text when there is no normal game: `NEBUDE`, `NEBUDE v MD`, `AGO`. |
| Player rows | One per person, name in column A. Of 38 rows, 23 are hidden, apparently inactive people *(assumption)*. |
| Guest rows | `Host1` to `Host6`. The cell holds `a` plus a name, for example `aJana` or `a Jana`. |
| Values | Mostly `a`/`A` (yes), `n`/`N` (no), `?` (maybe), sometimes with a note such as `a + Jana`. |
| `Spolu hráčov` | Counts cells that start with `a`. A cell such as `a + Jana` counts as one person, so someone corrects the total by hand: the formula for 2026-12-25 ends with `+ 2`, and two other dates hold a typed number. |
| Row below the total | Marks a regular who plays without signing up. Not part of the total. |
| `Log` | An existing script records manual edits: time, value, name, date. |
| `AGO` columns | A weekend at a cottage with the same group, leaving on Friday after the game. The owner's convention is two columns, one per night. In 2026 each weekend has only one `AGO` column, and people wrote the night into the cell (`apiatok`). |
| Cell notes | The existing script writes the sign-up number of a player into the note of the cell. |

**Consequence for substitutes.** The order is only partly known today. Section 6 explains why and proposes a fix.

## 2. Architecture

```
phone: static page  --HTTPS-->  Google Apps Script (runs as sheet owner)  -->  Google Sheet
                                                                               ^
                                               people without a smartphone ----+  (by hand)
```

- **Page:** plain HTML, CSS and JavaScript, no framework and no build step.
- **Backend:** a web app in the same Apps Script project that is already attached to the sheet. It runs as the owner and accepts anyone. Manual edits and the app then share one set of rules (section 6).
- **Data:** no database. Attendance lives only in the sheet. One small extra tab, `app`, stores the admin names.

**Why not serve the page from Apps Script directly?** Google [does not support](https://developers.google.com/apps-script/guide_troubleshooting)
being signed in to several Google accounts at once for Apps Script web apps, and players may be. The static page therefore
calls Apps Script with `credentials: "omit"`, so no Google account is involved. Another developer
[reports](https://groups.google.com/g/google-apps-script-community/c/I434-HY6kLw) that this approach solved the problem. T1.3 verifies it here.

Google's [quotas](https://developers.google.com/apps-script/guides/services/quotas) (30 simultaneous executions per user,
6 minutes per execution) are far above what a group of this size needs.

## 3. Screens

```
+------------------------------+   +------------------------------+
| Volejbal          Jana  [v]  |   | Ďalšie termíny               |
|                              |   |                              |
| Piatok 8. 1.  15:00          |   | 15. 1.   3 / 12   [Idem]     |
|        9 / 12  Hrá sa        |   | 22. 1.   0 / 12   [Idem]     |
|                              |   | 29. 1.   ZRUŠENÉ             |
| [Áno] [Skôr áno]             |
| [Skôr nie] [Nie]             |   |                              |
|                              |   +------------------------------+
| 1. Jana                      |
| 2. Adam                      |   Admin names also see, per date:
| 3. Nina (hosť)         [x]   |   [Zrušiť] [Obnoviť] [Čas]
| ...                          |   and [+ Termín]
| Náhradníci                   |
| 13. Oto                      |
| [+ Pridať hosťa]             |
+------------------------------+
```

- First visit: pick your name from the list of visible player rows. The phone remembers it. No password.
- Fewer than 8: "Chýbajú N hráči". From 8 to 12: "Hrá sa". Above 12: the extra people are listed as "Náhradníci".
- A person who signs up in 13th place or later is told at once: "Si náhradník č. N".

An `AGO` date is shown as its own card, "Chata", next to the game on the same day:

```
| Chata  19. 6. - 21. 6.          |
| Noc piatok/sobota    Ide 14     |
|            [ Idem ] [ Nejdem ]  |
| Noc sobota/nedeľa    Ide 11     |
|            [ Idem ] [ Nejdem ]  |
```

## 4. Rules

| Topic | Rule |
|---|---|
| Reading a cell | Ignore case and surrounding spaces. Starts with `a` = yes, starts with `n` = no, starts with `?` = undecided, empty = no answer. Anything else is shown as written and not counted. This is the sheet's own rule, except that the sheet does not ignore a leading space. |
| Headcount shown | The value of `Spolu hráčov`, so the app and the sheet always agree, including corrections made by hand. If it is higher than the number of names, the difference is shown as "+2 bez mena". |
| Answers | `a` = yes, `?a` = rather yes, `?n` = rather no, `n` = no. The two uncertain values start with `?`, so the sheet does not count them (Q8). An old plain `?` is shown as undecided. |
| Writing a cell | One of the values above for players, `a <name>` for guests. Removing a guest clears the cell. |
| Finding the cell | Row by the name in column A, column by position plus its date. Never by a fixed address, because rows and columns get inserted. |
| Simultaneous edits | No protection, by the owner's decision. The last write wins. |
| Sign-up order | By the time of the "yes", see section 6. |
| Substitutes | Everyone after 12th place in that order. They may still come and rotate. When someone signs off, the first substitute moves up. |
| Guests | Take places in the same order as players. One guest per cell. When all six rows are full, the app says so. |
| Log | Google [does not run edit triggers](https://developers.google.com/apps-script/guides/triggers) for changes made by a script, so the app writes its own rows to `Log`, marked as coming from the app. |
| Cancelled date | An admin action writes `NEBUDE` to row 4. Existing sign-ups stay in place, so restoring the date brings them back. |
| Regular who does not sign up | Not counted. The 13th person signed up is the first substitute. The app leaves that row alone. |
| Cottage (`AGO`) | Two adjacent columns, one per night: Friday to Saturday and Saturday to Sunday. The app writes `a` or `n` into each column, so one night or both can be chosen. Each night has its own headcount. No limit of 12, no minimum and no substitutes. A lone `AGO` column, as in 2026, is shown as a single choice. |
| Admins | People who look after the gym and attendance. They need no Google account: the admin actions run through the app like everything else. Their names are listed in the `app` tab, starting with the owner, who can add others there. |
| Fewer than 8 | The app only shows a warning. An admin decides. |
| Adding a date | Weekly Fridays already exist. "Add date" is for extra days: it inserts a column in date order, and must keep the `previous + 7` date formulas correct. |

## 5. Hosting options

Only the static page needs a host. Checked 2026-12-25.

| Option | Free with a public repository | Free limit | Verdict |
|---|---|---|---|
| **GitHub Pages** (recommended) | [yes](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) | [1 GB site, 100 GB a month](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) | no new account, publishes on push |
| Firebase Hosting | yes | [10 GB storage, 10 GB transfer a month](https://firebase.google.com/docs/hosting/usage-quotas-pricing.md.txt); the price list shows the same limit as 360 MB a day | runner-up, uses the owner's Google account |
| Cloudflare Workers static assets | yes | [asset requests unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations) | needs a new account |
| Vercel Hobby | yes | [100 GB a month](https://vercel.com/docs/plans/hobby) | needs a new account |
| Netlify Free | yes | [300 credits; a release costs 15](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) | needs a new account, about 19 releases a month |
| Apps Script itself | yes | [script quotas](https://developers.google.com/apps-script/guides/services/quotas) | rejected: several Google accounts (section 2) |
| Owner's own server | yes | none | last resort, by the owner's wish |

Expected traffic: 20 people x 1 visit a week x 0.2 MB = about 17 MB a month, far below every limit.

The page is plain files, so moving between hosts later means only a new link.

## 6. Existing script and its modernisation

### What runs today

One file with one function, `onEdit` (77 lines), started by Google after every manual edit. There are no other triggers,
and the 16 runs of the last 7 days all succeeded, each taking 1.2 to 4.6 seconds. On a plain `a` it stores the time in
the hidden tab `zapisy`, counts the plain `a` cells of that date and writes the count into the cell note as the sign-up
number. Numbers above 12 turn red. On a sign-off it lowers the higher numbers by one. Every edit is appended to `Log`.

### Where the numbers go wrong

Measured on the 45 dates played from 2026-01-09 to 2026-12-25. Causes come from reading the code and were not reproduced.

| # | Finding | Cause in the code |
|---|---|---|
| M1 | 97 of 380 plain `a` cells of players have no number, and 91 of those are missing from `Log` too | Only one cell per edit is handled, so filling or pasting several dates at once records just one. This is the likely cause, not a proven one. |
| M2 | 15 of 45 dates have the same number twice, and on 11 dates the numbers disagree with the times in `Log` | The number is a count at that moment and is never recalculated. Typing `a` again gives the person a new, higher number. |
| M3 | Guests get no number (79 guest entries) | Only rows 5 to 42 are counted, while the sheet's own total includes guests. |
| M4 | `A`, `a + name` and similar get no number (21 player entries) | The comparison accepts only a lowercase `a` with nothing after it. |
| M5 | Fixed row numbers 5, 42 and 43, and `zapisy` addressed by position | Inserting a row or a column shifts the data. The dates in `zapisy` already do not line up with the main tab. |
| M6 | It reacts to edits on any tab | The tab is not checked. |
| M7 | Entries made by the app would get no number | Google [does not run `onEdit`](https://developers.google.com/apps-script/guides/triggers) for changes made by a script. |

### Proposal

| # | Change | Solves |
|---|---|---|
| N1 | One shared function assigns the order. `onEdit` and the app both call it. | M7 |
| N2 | The order is always recalculated for the whole date from the time of each "yes". Typing `a` again keeps the original time. | M2 |
| N3 | Every cell of an edit is handled, including fills and pastes. | M1 |
| N4 | The rules for reading a cell from section 4 apply. Rows are found by their labels, not by numbers. | M4, M5 |
| N5 | Guests are part of the same order (question Q12). | M3 |
| N6 | `Log` becomes the only record of times, found by name and date. `zapisy` is no longer written, but it is kept. | M5 |
| N7 | Only the attendance tab is watched. | M6 |
| N8 | The column is read and written in one step instead of cell by cell, which should shorten the run. | speed |

People see no difference in the sheet: the number stays in the cell note, above 12 stays red, and `Log` keeps its columns.
Existing entries without a time keep their current number as a hint; those without a number follow in row order.
All of this is developed in the test copy. The live script is replaced only in T6, after a backup of its source.

## 7. Known limits, accepted by design

- Anyone with the link can sign up or off as anyone, including as an admin.
- The app needs an internet connection.
- A companion written as `a + Jana` is counted only if someone corrects the total by hand, as today. In the app, a companion is added as a separate guest, so no correction is needed.
