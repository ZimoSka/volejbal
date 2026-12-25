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
- **Data:** no database. Attendance lives only in the sheet. One small extra tab, `Admini`, stores the admin names; only the owner can edit it.

**Why not serve the page from Apps Script directly?** Google [does not support](https://developers.google.com/apps-script/guide_troubleshooting)
being signed in to several Google accounts at once for Apps Script web apps, and players may be. The static page therefore
calls Apps Script with `credentials: "omit"`, so no Google account is involved. Another developer
[reports](https://groups.google.com/g/google-apps-script-community/c/I434-HY6kLw) that this approach solved the problem. T1.3 confirmed it here in Chrome and Edge.

Google's [quotas](https://developers.google.com/apps-script/guides/services/quotas) (30 simultaneous executions per user,
6 minutes per execution) are far above what a group of this size needs.

## 3. Screens

One topic per page, because most people look on a phone:

| Page | Content |
|---|---|
| Piatok | The nearest Friday only: is there a game, how many are signed up, yes or no, an optional note. |
| Kto hrá | Names: players, substitutes, not coming, no answer yet. Guests are added here. Any date can be chosen. |
| Ďalšie | Later dates, each with yes and no in one tap. A tap on the date opens its names. |
| História | Who changed what and when. |
| Admin | Only for admin names: time, place, not playing, an extra date. |

- First visit: pick your name from the list of visible player rows. The phone remembers it. No password.
- The first page always shows the nearest Friday, also when nobody plays that day.
- One hour after its start a date disappears from the page and the next Friday takes over. A date marked as not playing counts from the usual time. A cottage night stays until midnight.
- Every date has one large state, told apart by colour, icon and text:

| State | When | Who decides |
|---|---|---|
| `HRÁ SA`, green | The gym is available and at least 8 people are signed up. | the count |
| `ZATIAĽ MÁLO ĽUDÍ`, yellow | The gym is available and fewer than 8 are signed up. Shows how many are missing. | the count |
| `NEHRÁ SA`, red | Row 4 holds `NEBUDE`: the gym is not available. | an admin |
| `ZMENA`, violet, next to one of the first two | Another gym or another time than usual. | an admin |

- Above 12: the extra people are listed as "Náhradníci".
- A person who signs up in 13th place or later is told at once: "Si náhradník č. N".

A cottage (`AGO`) column is one night. It is listed on "Ďalšie" with its own yes and no.

## 4. Rules

| Topic | Rule |
|---|---|
| Reading a cell | Ignore case and surrounding spaces. The first letter, and a `?` right after it, give the answer. The rest is the note, or the name in a guest row. Anything unclear is shown as written. |
| Headcount shown | The value of `Spolu hráčov`, so the app and the sheet always agree, including corrections made by hand. If it is higher than the number of names, the difference is shown as "+2 bez mena". |
| Answers | `a` = yes, `a?` = rather yes, `n?` = rather no, `n` = no. "Rather yes" takes a place, and the sheet's own total counts it too. An old plain `?` is shown as undecided. |
| Writing a cell | One of the values above for players, `a <name> (<who added them>)` for guests. Removing a guest clears the cell. |
| Notes, yes and rather yes | In the cell after a comma: `a, prídem 15:30`. The app shows the note under the name. |
| Notes, no and rather no | In the hover note of the cell. The sheet colours a cell green when it contains the letter "a" anywhere, so text such as `n, práca` would turn green. Text typed by hand is still read. |
| Formatting | The app and the script never set colours or change conditional formatting. |
| Finding the cell | Row by the name in column A, column by position plus its date. Never by a fixed address, because rows and columns get inserted. |
| Simultaneous edits | No protection, by the owner's decision. The last write wins. |
| Sign-up order | By the time of the "yes", see section 6. |
| Order | Players by the time of their yes, then guests by theirs. A player who signs up later still goes ahead of every guest. |
| Substitutes | Players from the 13th place, and guests always. When someone signs off, the first substitute moves up. |
| Guests | Listed separately as substitutes, with who added them. One guest per cell. When all six rows are full, the app says so. |
| Log | See section 6. |
| Cancelled date | An admin action writes `NEBUDE` to row 4. Existing sign-ups stay in place, so restoring the date brings them back. |
| `Nezapisany FICO` | Does not take one of the 12 places, because his attendance cannot be predicted. The 13th person signed up is the first substitute. The app leaves that row alone. |
| Cottage (`AGO`) | An admin adds it for a Friday: two columns, Friday to Saturday and Saturday to Sunday, next to the game. Each night has its own headcount, counted by the app from the names. No limit of 12, no minimum, no order and no substitutes. The total formula of these columns skips row 4, where `AGO` itself would count as a person. |
| Admins | People who look after the gym and attendance. They need no Google account: the admin actions run through the app like everything else. Their names are listed in the `Admini` tab, which only the owner of the sheet can edit. |
| Fewer than 8 | The app only shows a warning. An admin decides. |
| Another gym or time | An admin sets both in one step. Row 4 then holds the time and the place, `17:00 Karlovka`. The time stays first, because the total also counts cells of row 4 that start with "a". The usual time is the most frequent one in row 4. |
| `NEBUDE v MD` | The game is on, but not in the usual gym (MD = Mlynská Dolina). Shown as another gym, place not known. |
| Missing Friday | If the nearest Friday (today included, until one hour after the start) has no column, the backend inserts it with the usual time. An admin then marks it as not playing if needed. |
| Broken dates | Deleting a column turns all later dates into `#REF!`. The backend writes the right date into the first broken cell and the rest recover. |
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

One file with one function, `onEdit`, which Google may start after a manual edit. On a plain `a` it counts the plain `a`
cells of that date, writes the count into the cell note as the sign-up number and turns numbers above 12 red. On a
sign-off it lowers the higher numbers by one. Every edit it sees is appended to `Log`.

### Why it is unreliable

| # | Finding | Cause |
|---|---|---|
| M1 | 97 of 380 plain `a` cells of players have no number, and 91 of those are missing from `Log` too. Three people account for most of the gaps: 115 of their 148 entries never reached `Log`. | Not known. The script was not started at all for those edits. See "What is known about M1". |
| M2 | 15 of 45 dates have the same number twice. | The number is a count at that moment and is never recalculated. Two people writing at once can get the same one. Typing `a` again gives a new, higher number. |
| M4 | `A`, `a + name` and similar get no number. | Only an exact lowercase `a` is accepted. |
| M5 | Inserting a row or a column shifts the data. | Row numbers are fixed in the code, and `zapisy` is addressed by position. |
| M6 | Entries made by the app would get no number. | Google [does not run edit triggers](https://developers.google.com/apps-script/guides/triggers) for changes made by a script. |

### What is known about M1

| Hypothesis | Prediction | Evidence | Result |
|---|---|---|---|
| The person is not signed in to Google | Fails for everyone who is not signed in | The owner sees it both work and fail for people who are not signed in. 1,613 of 1,908 `Log` rows have no e-mail address. | Refuted |
| The script starts and then fails | Failed runs in the execution list | Last 7 days: 16 runs, 16 `Log` rows, no failure. Older runs could not be checked. | Not supported |
| Two people write at once | Gaps close to other edits. Google [queues at most two](https://developers.google.com/apps-script/guides/triggers) such runs. | 28 of 80 saved versions of the sheet have no `Log` row nearby. For all 28 the previous logged edit was at least 4 minutes older. A saved version can also be a comment or a format change. | Does not explain these gaps. It can still cause duplicates (M2). |
| It depends on the person's device, browser or app | Gaps stay with the same people and change when their device changes | Three people have 115 of 148 entries missing. One person's entries changed from nearly always logged to nearly never logged around mid-April 2026. | Best supported, not proven. The exact cause is unknown. |

The design therefore does not depend on the cause: R2 compares the contents of the sheet and needs no signal from the browser.

### Proposal: compare the sheet, do not rely on single edits

The backend keeps a copy of the last known state in a hidden tab. One function compares the sheet with that copy, logs
every difference and recalculates the order. It does not matter who made the change, how, or in which browser.

```
edit in the sheet  --> installable trigger --+
app writes         --> web app --------------+--> one function, one run at a time:
every 5 minutes    --> timer ----------------+      compare -> log -> order -> save the copy
```

| # | Part | What it does |
|---|---|---|
| R1 | [Installable trigger](https://developers.google.com/apps-script/guides/triggers/installable) | Reacts within seconds when Google reports an edit. It may miss the same edits as today (M1), so nothing relies on it alone. |
| R2 | Timer every 5 minutes | Catches everything the trigger missed, whatever the reason. If a cell changes twice between two runs, only the final value is seen. The time in the log is then at most about 5 minutes late. |
| R3 | App | Calls the same function right after its own write. |
| R4 | [Script lock](https://developers.google.com/apps-script/reference/lock/lock-service) | Two changes at once are processed one after the other. This only protects the numbering. It never refuses anyone's entry. |
| R5 | Order | Always recalculated for the whole date from the times. Repeating `a`, or changing between `a` and `a?`, keeps the place. Signing off loses it. |
| R6 | Number in the sheet | Stays in the note of the player's cell. Guests get none. No colours are set, so the red font above 12 is dropped. |

Timer cost: 288 runs a day at an assumed 3 seconds is about 15 minutes, against a
[limit of 90 minutes a day](https://developers.google.com/apps-script/guides/services/quotas).

### Log

`Log` stays and keeps its five columns. Two are added: old value and source (app, sheet or automatic repair). The tab's filter must cover all seven columns, otherwise sorting tears the rows apart.

- For an entry from the app, `User` is the name chosen in the app. In rows of the original script it is an e-mail address, which the app never shows.
- For an entry in the sheet, Google does not reliably reveal the person, so `User` stays empty. The log shows whose row changed, when, and from what to what.
- The app gets a "História" screen with the newest changes first, by time and not by the order of rows, and a filter by date and player.

### Start

Existing entries keep their current number as the starting order. Those without one follow in row order.
Changes are developed in the test copy first. The live script was replaced in T6, after a backup of its source.

## 7. Verification

Signing up needs no verification, by the owner's decision. Admin actions do. The backend checks it, the page only shows the right form.

| Part | How it works |
|---|---|
| Sign in with Google | The page gets a signed token from Google and sends it to the backend, which checks the signature, the audience, the issuer and the expiry. The account's e-mail gives the person's name, so there is no name to pick. After the first sign-in the account is recognised by its permanent number. |
| Accounts | E-mail and name pairs, edited by the owner on the Admin page. Stored in the script's private properties, because everybody with the link can read the sheet. `setup` adds the owner's own account. |
| Password | For an admin without a listed Google account. The owner sets it on the Admin page. Only a salted hash is stored. Five wrong attempts lock the name for 15 minutes. |
| Device key | Returned after either check and kept by the page for 180 days. It is signed by the backend. A change of the person's password or account cancels it. A cookie would not work reliably, because the page and the backend are on different sites. |
| Owner | The first name in the protected `Admini` tab. Only the owner edits passwords and accounts. |

## 8. Known limits, accepted by design

- Anyone with the link can sign up or off as anyone. Admin actions in the app need a verified device (section 7). Whoever can edit the sheet can still change the time row there.
- The app needs an internet connection.
- A companion written as `a + Jana` is counted only if someone corrects the total by hand, as today. In the app, a companion is added as a separate guest, so no correction is needed.
