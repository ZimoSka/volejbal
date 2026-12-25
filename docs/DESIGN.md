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
| `Nezapisany FICO` | Usually 1. In most weeks `Realita` equals `Spolu hráčov` plus this value, so the real headcount is one higher. |
| `Log` | An existing script records manual edits: time, value, name, date. |
| Cell notes | On many player cells that contain plain `a`, a number that matches the order of sign-up *(assumption: written by the same script)*. |

**Consequence for substitutes.** The order of sign-up is only partly known today. Of 535 "yes" cells from
2026-01-09 to 2027-01-15, 399 have any log entry and 316 have an order number. The app needs its own record (section 4).

## 2. Architecture

```
phone: static page  --HTTPS-->  Google Apps Script (runs as sheet owner)  -->  Google Sheet
                                                                               ^
                                               people without a smartphone ----+  (by hand)
```

- **Page:** plain HTML, CSS and JavaScript, no framework and no build step.
- **Backend:** a separate Apps Script web app that runs as the owner and accepts anyone. The existing script is left alone.
- **Data:** no database. Attendance lives only in the sheet. One small extra tab, `app`, stores first-seen times and admin names.

**Why not serve the page from Apps Script directly?** It would remove the need for hosting, but a
[community guide](https://sites.google.com/view/appsscripts/web-apps/solving-issues-on-mobile) describes such pages failing
to open on phones signed in to several Google accounts. It stays the fallback if T1.3 fails.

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
| [ IDEM ] [ NEJDEM ] [ ? ]    |   |                              |
|                              |   +------------------------------+
| 1. Jana                      |
| 2. Peter                     |   Admin names also see, per date:
| 3. Eva (hosť)          [x]   |   [Zrušiť] [Obnoviť] [Čas]
| ...                          |   and [+ Termín]
| Náhradníci                   |
| 13. Karol                    |
| [+ Pridať hosťa]             |
+------------------------------+
```

- First visit: pick your name from the list of visible player rows. The phone remembers it. No password.
- Fewer than 8: "Chýbajú N hráči". From 8 to 12: "Hrá sa". Above 12: the extra people are listed as "Náhradníci".
- A person who signs up in 13th place or later is told at once: "Si náhradník č. N".

## 4. Rules

| Topic | Rule |
|---|---|
| Reading a cell | Ignore case and surrounding spaces. Starts with `a` = yes, starts with `n` = no, starts with `?` = maybe, empty = no answer. Anything else is shown as written and not counted. This is the sheet's own rule, except that the sheet does not ignore a leading space. |
| Headcount shown | The value of `Spolu hráčov`, so the app and the sheet always agree, including corrections made by hand. If it is higher than the number of names, the difference is shown as "+2 bez mena". |
| Writing a cell | `a`, `n` or `?` for players, `a <name>` for guests. Removing a guest clears the cell. |
| Overwriting a note | If the current cell has extra text, such as `a + Jana`, the app asks before replacing it. |
| Finding the cell | Row by the name in column A, column by position plus its date. Never by a fixed address, because rows and columns get inserted. |
| Simultaneous edits | Writes take a script lock. If the cell changed since the page was loaded, the write is refused and the page reloads. |
| Sign-up order | The `app` tab stores when each "yes" was first seen. The app records its own writes immediately. Manual entries are picked up when anyone opens the page and by a timer. Signing off loses the place. |
| Existing entries at launch | Ordered by the log, then by the order number in the cell note, then by row. |
| Substitutes | Everyone after 12th place in that order. They may still come and rotate. When someone signs off, the first substitute moves up. |
| Guests | Take places in the same order as players. One guest per cell. When all six rows are full, the app says so. |
| Log | Google [does not run edit triggers](https://developers.google.com/apps-script/guides/triggers) for changes made by a script, so the app writes its own rows to `Log`, marked as coming from the app. |
| Cancelled date | An admin action writes `NEBUDE` to row 4. Existing sign-ups stay in place, so restoring the date brings them back. |
| Fewer than 8 | The app only shows a warning. An admin decides. |
| Adding a date | Weekly Fridays already exist. "Add date" is for extra days: it inserts a column in date order, and must keep the `previous + 7` date formulas correct. |

## 5. Known limits, accepted by design

- Anyone with the link can sign up or off as anyone, including as an admin.
- Two manual entries made between two checks get the same first-seen time. Their order then falls back to the row order.
- The app needs an internet connection.
- A companion written as `a + Jana` is counted only if someone corrects the total by hand, as today. In the app, a companion is added as a separate guest, so no correction is needed.
