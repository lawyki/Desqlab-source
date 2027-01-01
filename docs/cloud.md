# Run Desq in the cloud

How www.desqlab.com runs, and how to run your own copy on Cloudflare. Back to the [README](../README.md).

## Set up

To use Desq without keeping your own computer on, run it on Cloudflare: a Worker stores tasks and images in R2, and a container runs the SymPy checker and the formula renderer. The container sleeps when you are not using it, so on the Workers Paid plan this usually stays within the included usage. Everything is in `wrangler.jsonc`, `Dockerfile` and `cloud/`. The container runs in Europe (`constraints` in `wrangler.jsonc`): choose the region nearest to your own users, because every new formula and calculation goes there and back.

1. In the Cloudflare dashboard, create an R2 bucket named `desq-data`.
2. Create the Worker from this repository (Workers & Pages → Create → Import a repository). Workers Builds builds the container image for you, so you do not need Docker. Build command: `npm ci`, deploy command: `npx wrangler deploy`.
3. Add a custom domain to the Worker (Settings → Domains & Routes), for example `desq.example.com`.
4. In Google Cloud, create an OAuth client of type "Web application" with your domain under Authorized JavaScript origins. People sign in inside the app with "Sign in with Google".
5. In the Worker's settings, add the variables `GOOGLE_CLIENT_ID` (that OAuth client) and `OWNER_EMAIL` (your sign-in email; several, comma-separated, all open the same notebook), optionally `GOOGLE_EXTRA_AUDS`, `TRANSLATE_MODEL`, `GUEST_GRADES_PER_DAY` (default 10) and `FREE_GRADES_PER_DAY` (default 6), `TYPESET_MODEL`, `GUEST_TYPESETS_PER_DAY` (default 10; all guests together 300 a day) and `FREE_TYPESETS_PER_DAY` (default 3; all visitors together `FREE_TYPESETS_TOTAL_PER_DAY`, default 100), and the secret `ANTHROPIC_API_KEY`. The grading model, `CLAUDE_MODEL`, is set in `wrangler.jsonc`; `GRADE_CHECK_MODEL` names the second grader's model (default: `claude-sonnet-5-6`, another one than the first grader's). For the Drive sync with no tab open, also the secrets `GOOGLE_CLIENT_SECRET` (the OAuth client's secret) and `DRIVE_TOKEN_KEY` (any long random string, e.g. from `openssl rand -base64 32`; changing it later means connecting Drive again).

Desq is free to use without signing in: the tasks are then kept in the visitor's own browser (IndexedDB), step checks work, and each visitor gets `FREE_GRADES_PER_DAY` gradings a day (counted by IP address; `/api/public/check` and `/api/public/grade` keep nothing). Signing in with Google keeps the tasks in R2, on every device, and turns on the two-way Google Drive sync; tasks written in the browser can then be moved into the account. Every signed-in email gets its own notebook: the owner's tasks live at the bucket root, everyone else's under `u/<hash>/`, and nobody can see another person's tasks. Other signed-in users grade with your API key, limited to `GUEST_GRADES_PER_DAY` gradings a day each; translation is only for the owner. Deleted tasks go to `trash/`.

Google ID tokens are only accepted when they were issued for `GOOGLE_CLIENT_ID` or for an audience listed in `GOOGLE_EXTRA_AUDS` (comma-separated).

**Microsoft sign-in** (optional): "Sign in with Microsoft" for school, work and personal accounts (`cloud/microsoft.mjs`). It shows once the variable `MICROSOFT_CLIENT_ID` is set, beside Google's button.

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), in a directory of your own: App registrations → New registration. Name `Desq`; supported account types: any Entra ID tenant and personal Microsoft accounts; redirect URI, type Web: `https://<your address>/signin/microsoft/done`.
2. Under Authentication, tick **ID tokens**. Leave access tokens off. No client secret is needed, so nothing expires.
3. Under Branding, set the home page, the terms and the privacy page.
4. Put the Application (client) ID in the Worker's variable `MICROSOFT_CLIENT_ID`.

A Microsoft account is known by its directory and person ids (`tid`, `oid`), never by its address, which whoever runs a directory can set to anything. So the same address at Google and at Microsoft is two notebooks, and `OWNER_EMAIL` never matches a Microsoft account. Desq asks for `openid profile` only. A school that lets its users accept apps needs to do nothing; one that does not can approve Desq for everyone at `https://<your address>/signin/microsoft/school`.

Staying signed in: Google's ID token lasts an hour, and Safari cannot renew it quietly, so after the sign-in the Worker gives the browser its own session (`POST /api/session`, `cloud/session.mjs`): a random id in the `desq_session` cookie (HttpOnly, Secure, SameSite=Lax), of which R2 keeps only the SHA-256 at `sys/sessions/`. It lasts 60 days from the last use, and Sign out ends it on the server (`POST /api/session/end`); "Sign out everywhere" ends all of that person's sessions (`/api/session/end-all`), and a nightly clean-up removes the ones that ran out. The Google token itself is never stored in the browser. No extra secret is needed.

**Sync with Google Drive** (signed in): Desq makes a `Desq` folder in My Drive (you can move it anywhere; Desq only ever asks for `drive.file`, the files it made or you picked) with one Markdown file per task in `Mathematics/`, `Physics/` and `Other/`: front matter, `# title`, `## Task (EN)`, `## Task (FI)`, `## Marking guidelines`, `## Answer` (formulas as `$...$` and `$$...$$`, images as `![](../images/<name>)`), then the gradings, which are only written, never read. Edit a file in Drive (web, the Drive folder on your computer, any editor) and the task follows on the next pass; edit a task in Desq and its file follows. Edited on both sides between two passes: Desq keeps its version and saves the Drive version as a `(Drive copy ...)` file next to it, with a banner on the task. Each set gets a folder in its subject folder (`Mathematics/<set title>/`) with its task files and a `_set.md` that lists the tasks and scores (written by Desq, never read back): move a task file into another set's folder to move the task, or back into `Mathematics/` to take it out of its set; a deleted set's folder goes to `Desq/Trash` once its files have moved out. A task in parts adds `parts: a:4, b:8` to the front matter and `## a) Task (EN)`, `## a) Task (FI)` and `## a) Answer` for each part. Files dropped into `Desq/Inbox` become tasks once (a `.md` in the task format directly, anything else through the same Claude call as Open from Drive). Nothing is deleted: deleted tasks move their file to `Desq/Trash`, trashed files move their task to the Desq trash. `Desq/images` holds the pasted images and `Desq/data` the full task JSON (replacing the old one-way `Desq backup` folder, which is left as it was). The sync runs in the open tab (`public/drivesync.js`, state in `meta/drive-sync.json` through `GET/PUT /api/drive/sync-state`): 20 s after a save, every 5 minutes and on "Sync now".

**Sync with no tab open** (phase 2, on once the Worker has the secrets `GOOGLE_CLIENT_SECRET` and `DRIVE_TOKEN_KEY`): connecting Drive uses Google's authorization-code flow; the Worker trades the code for a refresh token (`POST /api/drive/connect`), stores it encrypted with AES-GCM at `meta/drive-refresh.enc` and hands the tab short-lived access tokens (`GET /api/drive/token`), so Drive never asks to sign in again. A Cron Trigger (`*/10 * * * *` in `wrangler.jsonc`) runs the same pass on the server for every connected notebook (listed in `sys/drive-users/`, no emails), skipped while an open tab has synced in the last 7 minutes (a closing tab tells the Worker, `POST /api/drive/tab-closed`, so the next pass goes ahead); tabs, devices and the server take turns through the lock `meta/drive-sync.lock` (`POST /api/drive/lock`, 2 minutes, renewed while a pass saves). "Disconnect" on the Google Drive card (Connections) revokes the token at Google and deletes it (`POST /api/drive/disconnect`); the folder and files stay. A permission withdrawn in the Google Account shows "Drive: connect again". Without the two secrets the sync works as before, in the open tab only, while Google's one-hour permission lasts. `npm test` runs the Markdown round trip on the tasks in `test/fixtures/` (set `DESQ_EXPORT` to an `/api/export` dump to test a whole notebook) and the sync pass against a fake Drive.

**Open from Drive** (signed in; needs `GOOGLE_PICKER_KEY`, a browser API key of the same Google Cloud project with the Google Picker API enabled; if you limit the key to websites, list every address your site answers on, `www.` included, and `https://docs.google.com/*`, where Google's window itself runs, or the window says "The API developer key is invalid"): pick study files in Google's own file window, which lets Desq open those files only: PDF, Google Doc, Word, text, LaTeX, Markdown or an image. Claude splits it into separate tasks (English and Finnish statements for the owner; as written for others, `GUEST_IMPORTS_PER_DAY` files a day, default 5). Answers or solutions found in the file become the task's marking guidelines, each task links back to its file, and opening the same file again only adds tasks that are not in Desq yet. Sub-parts a), b), c) of one exercise stay together as one task in parts. With "Put the new tasks in a new set" (on by default) they become a set named after the file.

To keep a plain-file copy of your notebook, `GET /api/export` with a Google ID token (`Authorization: Bearer ...`) returns that user's tasks. From Google Apps Script: `UrlFetchApp.fetch(url + '/api/export', { headers: { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() } })` (add the `openid` and `userinfo.email` scopes to the manifest). The token's audience is the OAuth client of the script's Google Cloud project: add it to `GOOGLE_EXTRA_AUDS`.

A task JSON can carry the Finnish statement itself in `promptHtmlFi` (next to the English `promptHtml`); `promptFiSourceHash` and `promptFiHash` (SHA-256 of the English and the Finnish statement when they were last in sync) tell which one changed.

## New accounts

Signing in only says who somebody is. Nothing is stored for a new person until they press **Create my notebook** in the steps after the first sign-in (`public/account.js`); until then every data route answers 403 with the code `no-account` (`cloud/account.mjs`). Creating accepts the Terms, whose version (`TERMS_VERSION` in `public/profile.js`: change it when `public/terms.html` changes) and date are kept with the choices in `meta/account.json` of that person's part of the bucket. Whoever had a notebook before these steps existed never sees them.

Creating passes the person check below when it is on, and counts against `NEW_ACCOUNTS_PER_DAY` for each network address (default 200, enough for a school behind one address).

The step "Which AI do you use?" shows only to people the connector is open to (`CONNECTOR`, below).

## The person check for visitors (optional)

Visitors' gradings, typesets and Lean runs spend your Claude key, so scripts could drain the daily allowances, and so could many throwaway accounts. With [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) on, those requests, and creating a new notebook, first need a pass (`cloud/human.mjs`, `public/human.js`). Turnstile runs in interaction-only mode, so most people see nothing. The pass is an HttpOnly cookie, `desq_human`, that lasts 6 hours and is tied to the visitor's address. Step checks, compiling your own LaTeX, everybody who is signed in with a notebook (held by the daily limits for guests) and the server's own Drive passes never need it.

1. In the Cloudflare dashboard, open Turnstile and add a widget for your domain. Widget mode **Invisible** never shows anyone a box (a few bots may get through); Managed shows a box when Cloudflare is unsure.
2. Add its site key as the variable `TURNSTILE_SITE_KEY` and its secret key as the secret `TURNSTILE_SECRET`.

Without both, the check is off. The pass is also asked for before anything wakes the Lean checker, which is the most expensive container.

## Limits that need no setting up

- One request carries at most 25 MB (an import of a whole notebook 50 MB). A signed-in guest makes at most 900 saves a minute (`WRITE_LIMIT` in `wrangler.jsonc`) and adds at most `GUEST_PICTURES_PER_DAY` pictures a day (default 1000).
- **Marking guidelines in the other language.** Made when somebody opens them and kept, a ready-made task's once for everybody. New ones: `GUEST_GUIDES_PER_DAY` for each guest (default 30), `GUEST_GUIDES_TOTAL_PER_DAY` for all of them (default 300), `FREE_GUIDES_PER_DAY` for each visitor (default 15, ready-made tasks only) and `FREE_GUIDES_TOTAL_PER_DAY` for all visitors (default 150).
- A guest's notebook holds at most `GUEST_STORAGE_MB` (default 1024, so 1 GB: tasks, history, trash and pictures; `cloud/storage.mjs`). At the limit nothing new comes in, but the tasks there can still be written in, up to 10 % over it. The owner has no limit. Several things sent at the same moment can go a little over.
- The step checker and pdflatex take people in turns (`server/fairqueue.js`), each within a memory limit, so one person sending heavy work does not hold up the others.
- Every formula is drawn with a clean MathJax (`server/mathjax/desq-fresh.js`): a `\def` in one never changes another.
- The settings of the browser tests (`ALLOW_PUBLIC`, `GRADER_MOCK`, `TURNSTILE_TEST`, `DEV_*`) do nothing except on `localhost`.

## The connector for Claude and ChatGPT

Claude and ChatGPT can be connected to a Desq notebook: they read tasks, answers, gradings, sets and progress, and add new tasks. The person copies the address (`https://<your address>/mcp`) from Connections, adds it in Claude as a custom connector (in ChatGPT: Plugins, Add, Add custom MCP server), signs in to Desq and presses Allow. The code is `cloud/connector.mjs` (sign-in, the Allow page, limits) and `cloud/connect-tools.mjs` (the tools).

1. Make a KV namespace for the connections: `npx wrangler kv namespace create desq-oauth`, and put its id in `wrangler.jsonc` under `kv_namespaces` (binding `OAUTH_KV`).
2. Set the variable `DESQ_ORIGIN` if your address is not `https://www.desqlab.com`: the connector's address is part of every key.
3. Only the owner can connect at first. The variable `CONNECTOR` set to `all` opens it to everyone who signs in, and `off` turns it off.

What it can and cannot do:

- **Tools**: `search_tasks`, `open_task`, `list_sets`, `open_set`, `get_progress` and `add_tasks`. None of them changes or deletes anything, grades, typesets or uses your Claude key. On the Allow page the person can leave adding out.
- **Held back**: the marking guidelines of a task and the comments of a grading until 80% of the points are there (or what `lock` in the console says), and every task and result of an exam until it is submitted.
- **Keys**: an access key lasts an hour and is renewed by the app; a connection ends after 60 days without use, or with Disconnect in Connections. The namespace holds keys only as hashes.
- **Who can ask**: only the apps listed in `CLIENTS` in `cloud/connector.mjs` (Claude, Claude Code and ChatGPT), each checked by the file on its maker's site. There is no open registration.
- **Limits** for each account: 1000 requests and 200 new tasks a day, 20 tasks in one go, and the per-minute limit `ANON_LIMIT`.

## Desq AI, the tutor in the corner

It works as soon as the Worker has a Claude key. On www.desqlab.com it is open to everyone who signs in (`TUTOR` in `wrangler.jsonc`); without that variable only the owner has it.

1. **Its own key (recommended).** Make a key in its own workspace in the Claude Console, with a monthly spend limit, and add it as the secret `TUTOR_API_KEY`. Without it the tutor uses `ANTHROPIC_API_KEY`.
2. **Who has it.** The variable `TUTOR` set to `all` opens it to everyone who signs in, `off` turns it off. It is never there without signing in.
3. **Limits.** `GUEST_TUTOR_PER_DAY` messages a day for each signed-in guest (default 30) and `GUEST_TUTOR_TOTAL_PER_DAY` for all of them together (default 300).
4. **Models.** `TUTOR_MODEL` writes the replies (default `claude-opus-5-6`), and `TUTOR_GUARD_MODEL` checks each one before it is shown, for a given-away answer and for anything not fit for a young student (default `claude-opus-5-6` too).

5. **A student's own AI** (Ada or Alan) is the field `ai` in the account's record `meta/account.json`. Its first questions are written out in `public/tutor-own.js`, so choosing one and answering them costs nothing.

6. **Dictation.** The binding `AI` in `wrangler.jsonc` (Workers AI, no key) turns recordings into words with Whisper large v3 turbo, about $0.0005 a minute after the free daily allowance. `GUEST_DICTATIONS_PER_DAY` for each signed-in guest (default 200), `GUEST_DICTATIONS_TOTAL_PER_DAY` for all of them (default 2000), counted in pieces of 20 to 45 seconds. The recording is not stored. Without the binding there is no microphone.

After changing the prompt or a model, run `node tests/tutor/ask.mjs` with a key: it begs and tricks the tutor for answers and prints what it says.

## The owner's console

`/console` (⌘K, Console) shows whoever signs in with `OWNER_EMAIL` what the server did with each of their own requests: the request, every call to Claude word for word, the answer or the whole error, the time, the tokens and about what it cost. Nothing needs setting up.

- **Who.** The Worker checks the sign-in for every request. For everybody else the addresses do not exist, and their requests are never recorded.
- **What is kept.** A day at most and the newest 1000, in R2 under `sys/console/`. Headers are not kept, and keys, tokens and pictures are left out.
- **Commands.** A fixed list (`help`): find requests, `status`, `account`, repeat what only reads or calculates, send a call to Claude again (it says the cost and asks first), `clear`.
- **Other accounts** (`cloud/allowances.mjs`). `accounts` lists them with a number, a shortened address, what each used today and its limits. `limit <account> x10` raises all daily limits of one account, `limit <account> chat 300` one of them (at most 1000 a day), `limit <account> usual` takes that back. `block <account>` stops an account at once: it can read its notebook and nothing else, and nothing is deleted; `unblock` lets it go on. `<account>` is the number or a part of the address that fits one account only. Kept in R2 under `sys/accounts/` without an address, and it counts from the next use, with no deploy. `lock 80` sets from which share of the points the full grading opens, for everyone; `lock 80 <account>` for one account, whose own number comes first, and `me` is your own notebook; `lock usual` takes it back. `account <account>` shows all settings of one, `reset <account>` puts its limits and lock back. An open page notices a new lock when somebody comes back to its tab. An account with a limit of its own does not count towards the total of all guests.
- **Prices** are written in `PRICES` in `cloud/console.mjs`.

## Another way: quicker solutions of solved tasks

Once a night Claude reads the level III tasks that were solved with full points and looks for a clearly quicker way. Review shows two of them at a time. The quicker way itself stays on the server until the student has found it (`server/another.mjs`, records in `meta/ways/`).

1. **Key.** `TUTOR_API_KEY`, or `ANTHROPIC_API_KEY` without it. The night's look goes through the Message Batches API at half the price, and each task is read once.
2. **Who has it.** `WAYS` in `wrangler.jsonc`: only the owner at first, `all` for everyone who signs in, `off` for nobody.
3. **Limits.** `WAYS_PER_NIGHT` tasks a night in all (default 60), `GUEST_WAYS_PER_NIGHT` for each guest (default 5). Comparing a second solution with the first: `GUEST_WAYS_PER_DAY` for each guest (default 10), `GUEST_WAYS_TOTAL_PER_DAY` for all of them (default 100).
4. **Models.** `CLAUDE_MODEL` finds and compares the ways, `TUTOR_GUARD_MODEL` reads each hint before it is kept (default `claude-haiku-5-5`).

Students under 18 use it. What Anthropic's [guidelines for organizations serving minors](https://support.claude.com/en/articles/9307344) ask for is here:

- **Told it is an AI**: in its name, under the field, in its own words when asked, and on the privacy page.
- **Filtering**: the second model also stops replies that are not fit for a 13-year-old, and a check that fails counts as a stop. When a message suggests that the student is in danger, a fixed card with help lines is shown instead of a model's words (`HELP` in `server/tutor.mjs`; check the numbers once a year).
- **Reporting**: "Report a reply" opens a mail to the contact address. The Worker's logs count the replies held back as unfit, never their text.
- **Public statement**: "Young students" on the privacy page. If a safeguard changes, change it there too.

## The calendar link

Everyone who signs in can show their exam days and coming reviews in the calendar they already use. "Turn on the calendar" in Connections makes a private address, `https://<your address>/calendar/<random>.ics`, that Google Calendar, Apple Calendar or Outlook subscribes to. It needs no setup. The code is `cloud/calendar.mjs`.

- **What it shows**: the names and times of exam days, and on a day when skills come back in Review, how many. Never tasks, answers, scores or the names of skills, and it sets no alarms.
- **Who can read it**: whoever has the address, because calendar apps cannot sign in. "Make a new link" and "Turn off" end the old address at once. It then shows an empty calendar for 60 days, so that calendar apps take the entries away.
- **How fast**: each calendar app decides when it looks again. Outlook says about every 3 hours, sometimes over a day; Google does not say.
- Do not add `/calendar/` to robots.txt: a calendar app that obeys it could not read the address.

## The address

The site's home is `https://www.desqlab.com`. Its earlier addresses, `desqlab.com` and `desq.lwyki.com`, stay attached to the Worker for good: their pages forward to the home address, first handing over a notebook kept only in that browser, and their `/api` keeps answering so open tabs keep saving. For your own copy set the variables `DESQ_ORIGIN` (your home address, for example `https://desq.example.org`) and `DESQ_OLD_HOSTS` (a comma-separated list of earlier hosts, or empty). The home address must be among the OAuth client's Authorized JavaScript origins, and the Turnstile widget must cover it.
