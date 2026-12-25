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
| `Nezapisany FICO` | Usually 1. A regular who never signs up or says whether he is coming. |
| `Log` | An existing script records manual edits: time, value, name, date. |
| `AGO` columns | A weekend at a cottage with the same group, leaving on Friday after the game. People state whether they come and for one or two nights. Existing values: `a`, `apiatok`, `a + pes`, `a2holikovci`. |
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

An `AGO` date is shown as its own card, "Chata", next to the game on the same day:

```
| Chata  19. 6. - 21. 6.   Ide 16 |
| [ Piatok - nedeľa ]             |
| [ Len piatok ] [ Len sobota ]   |
| [ Nejdem ] [ ? ]                |
```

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
| `Nezapisany FICO` | Does not take one of the 12 places, because his attendance cannot be predicted. The 13th person signed up is the first substitute. The app leaves that row alone. |
| Cottage (`AGO`) | No limit of 12, no minimum and no substitutes. Values written: `a` = both nights, `apiatok` = Friday night only, `asobota` = Saturday night only *(assumption: `a` means both nights; `asobota` is new)*. All start with `a`, so the sheet's count still works. |
| Admins | People who look after the gym and attendance. They need no Google account: the admin actions run through the app like everything else. Their names are listed in the `app` tab, starting with the owner, who can add others there. |
| Fewer than 8 | The app only shows a warning. An admin decides. |
| Adding a date | Weekly Fridays already exist. "Add date" is for extra days: it inserts a column in date order, and must keep the `previous + 7` date formulas correct. |

## 5. Hosting options

Only the static page needs a host. All free plans below are far larger than this group needs. Checked 2026-12-25.

| Option | Private repository | Notes |
|---|---|---|
| **Cloudflare Pages** (recommended) | yes | Publishes on every push. [500 builds a month](https://developers.cloudflare.com/pages/platform/limits). Needs a Cloudflare account. |
| Firebase Hosting | yes | Uses the owner's Google account, no payment card. [10 GB storage, 360 MB a day](https://firebase.google.com/pricing). Publishing needs a command or a GitHub Action. |
| GitHub Pages | [paid plan only](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) | No new account. On the free plan the repository must be public. |
| Vercel Hobby | yes | [100 GB a month](https://vercel.com/docs/plans/hobby). Needs a Vercel account. |
| Netlify Free | yes, for a personal repository | [300 credits a month, 15 per release](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), so at most 20 releases. The tightest limit here. |
| Apps Script itself | yes | No host at all, but may fail to open on phones with several Google accounts (section 2). |
| Owner's own server | yes | Last resort, by the owner's wish. |

The page is plain files, so moving between hosts later means only a new link.

## 6. Known limits, accepted by design

- Anyone with the link can sign up or off as anyone, including as an admin.
- Two manual entries made between two checks get the same first-seen time. Their order then falls back to the row order.
- The app needs an internet connection.
- A companion written as `a + Jana` is counted only if someone corrects the total by hand, as today. In the app, a companion is added as a separate guest, so no correction is needed.
