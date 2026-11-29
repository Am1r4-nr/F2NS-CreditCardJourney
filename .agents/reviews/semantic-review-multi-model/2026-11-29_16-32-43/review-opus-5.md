# Accounts, credit score history, CCRIS import and a phone/PWA shell

Seven commits turn the prototype from a single-visitor journey into a multi-account app with a phone identity. Accounts, passwords and per-user journeys live in `localStorage` (deliberately: there is no server), applying now requires a sign-up, and a new `#/account` route carries a profile page with an activity dropdown, credit-score history and a CCRIS summary that can be seeded by uploading the eCCRIS PDF and parsing it in the browser with pdf.js. Below 768px the app swaps to a separate phone shell (top bar, floating tab bar, card-style home) by re-pointing the cyan palette to orange through an `html.mobile` class, and a manifest plus a hand-written service worker make it installable and offline-capable. `npm run typecheck` and `npm run check:logic` pass, and the UAT suite grew by six scenarios plus a PWA check.

Watch for: the CCRIS PDF reader silently merges two facilities into one and silently drops facilities whose label and amount land in different text rows (both confirmed by running the parser); an unfound instalment is imported as RM0/month, which quietly understates the debt-to-income figure the summary leads with (confirmed); the score trend compares readings from different bureaus even though the page warns users not to (confirmed); the service worker caches whatever the server returns for a navigation, so an error page can become the offline shell (confirmed); password hashing silently changes algorithm depending on whether the page is a secure context, so an account created while testing over LAN http cannot log in over https (confirmed); and the phone home page has no `#page-title`, so the skip link and the route-change focus move both do nothing there (confirmed).

**Verdict**: NEEDS_CHANGES

## High-level view

Accounts are a flat `localStorage` list keyed by lowercased email, with a salted SHA-256 password hash, and each account's journey is a second key holding the whole app state serialised as one blob. The browser-only model is stated in the code, in the sign-up tick box and in `docs/UAT.md`, so the storage choice itself is in scope only where it bites: the hash algorithm silently degrades to a 32-bit non-crypto fallback when `crypto.subtle` is unavailable, there is no session boundary (the signed-in account rides along in the persisted state, so reopening the browser resumes the session with no re-auth), and `hydrate` validates `scores` and `ccris` on load but trusts `account`, so a corrupt value takes the render down instead of falling back to signed out.

Google sign-in has two modes selected by `VITE_GOOGLE_CLIENT_ID`: a clearly labelled simulation with a sample profile, and the real Google Identity Services button. The real path decodes the ID token in the browser and trusts its `name` and `email` with no signature or nonce check. The file says so in a comment, and with no server there is no alternative, but it means the "real" mode is not a real sign-in and should not be enabled anywhere that matters.

The CCRIS import is the riskiest new code. `parseCcrisLines` splits the PDF text into blocks at type keywords and pulls amounts with label regexes, which is a reasonable approach for a format nobody had a sample of, and the UI frames every result as a draft the user must check. The implementation has three confirmed failure modes that the draft framing does not cover, because they remove or mix facilities rather than getting a number slightly wrong.

Score tracking stores a list of hand-entered readings with a source label, and the page tells users that each bureau has its own scale and that only same-bureau scores are comparable. The trend and the chart ignore the source field entirely, and validation imposes CTOS's 300–850 range on every source.

The phone shell is a parallel set of components chosen by a media query rather than CSS breakpoints, which keeps the phone markup genuinely separate instead of hiding desktop chrome. Two things leak: the mobile stylesheet pins the compare bar to the same offset as the walkthrough panel, so on a phone the walkthrough covers the compare bar completely, and the new profile page stacks a 744px-tall nav above its content panel, so tapping a section changes something entirely below the fold.

The service worker is network-first for navigations and stale-while-revalidate for everything else, with the app shell precached at install. It caches responses without checking status on the navigation path (the asset path does check), writes to the cache outside `waitUntil`, and takes over immediately while deleting the previous cache, which is the combination that breaks lazily imported chunks like pdf.js for already-open tabs after a deploy.

Test coverage is better than the feature count suggests: the score and CCRIS maths, the PDF line assembly and the parser all have unit assertions, and UAT-12 through UAT-18 drive sign-up, Google, the profile, score entry, the CCRIS forms, the real encrypted-PDF upload and the phone layout. The gaps are the ones that matter for the bugs above: no parser case where a heading precedes its figures, no case where a label and its amount end up on separate rows, and the 375px horizontal-overflow sweep still excludes the new `account` route.

<details>
<summary>Issues (23)</summary>

1. **Parser merges facilities** — a facility heading that appears before any amounts swallows the following headings, so two facilities become one row carrying the first lender's name, the first heading's type and the second facility's amounts. Start a new block on every type keyword and drop figure-less blocks at the end.
2. **Parser drops facilities** — `itemsToLines` buckets rows by `Math.round(y/3)*3`, so items 1–2 units apart can split into separate lines; the label regexes forbid newlines, so the facility disappears with no warning. Cluster by gap instead of a fixed grid, or let the amount regexes look at the next line.
3. **Unfound instalment becomes RM0** — `fmt(d.monthly ?? 0)` imports a missing instalment as `0`, which passes validation and silently lowers the headline debt-to-income figure. Leave it blank like `limit` and `outstanding` so the user has to fill it.
4. **Imported facilities are always open** — `toAccount` hard-codes `settled: false` and the parser has no notion of a closed facility, so a report containing settled accounts imports as current debt.
5. **Misleading error for a failed pdf.js load** — any non-password failure, including the dynamic `import('pdfjs-dist')` failing offline, becomes `unreadable`, which tells the user to download the report from eCCRIS again. Distinguish a load failure from a bad file.
6. **Trend compares different bureaus** — `scoreTrend` and the chart use the two newest entries regardless of `source`, producing a change figure the same page warns is meaningless. Compute the trend per source, or at least suppress it when the two newest readings differ.
7. **One score range for every bureau** — `validateScore` enforces 300–850 for all of `SCORE_SOURCES`, so a report on another scale cannot be entered and the error tells the user to check their report. Make the range depend on the source.
8. **Hash algorithm depends on the security context** — `hashPassword` falls back to a 32-bit DJB2 loop when `crypto.subtle` is missing, with no marker in the stored record, so an account created over LAN http fails to log in over https with "the email or password is not right". Record the scheme, or refuse sign-up when `crypto.subtle` is unavailable.
9. **Unverified Google ID token** — the real-client path trusts `name`/`email` from a client-side base64 decode, accepts a token with no `email_verified` claim, and checks no nonce. Keep the real mode out of any deployed build until a server verifies the token.
10. **No session boundary** — the signed-in `account` is part of the persisted state, so closing and reopening the browser resumes the session with full access to the CCRIS and score history. Keep the session separate from the journey blob, or re-prompt on load.
11. **`account` is not validated on load** — `hydrate` filters `scores` and `ccris` but spreads `account` through untouched; a malformed value crashes `account.name.trim()` in three components and blanks the app instead of falling back to signed out.
12. **Saves fail silently** — `saveUserData` swallows quota and permission errors while the UI promises "your answers are saved as you go". Surface the failure.
13. **Two full-state writes per keystroke** — the per-account save effect runs on every state change alongside the existing shared-key write, serialising the whole state twice synchronously. Debounce it.
14. **Service worker caches error pages** — the navigation branch caches the response with no `res.ok` check (the asset branch has one), so a 500 or maintenance page can become the offline shell until the next successful load.
15. **Cache writes outside `waitUntil`** — both branches fire `caches.open(...).then(put)` without extending the event, so the worker can be killed before the write lands.
16. **`skipWaiting` + cache wipe breaks open tabs** — a new worker claims existing clients and deletes the old cache, so a page loaded from the previous build fails to fetch its lazily imported chunks (pdf.js, used by the CCRIS upload). Prompt for reload instead of claiming silently.
17. **Manifest locks portrait** — `"orientation": "portrait"` prevents landscape in the installed app, including for users who rely on it. Drop it unless the layout genuinely breaks.
18. **No focus target on the phone home** — `MobileHome` uses `id="mh-title"`, so the route-change focus move and the "Skip to content" link both find nothing on the one page phone users land on. Reuse `id="page-title"`.
19. **Profile sections land off-screen on a phone** — the left nav is 744px tall at 375px wide, so tapping a section updates a panel below the fold with no scroll or focus move. Move focus to the panel heading or scroll it into view.
20. **Walkthrough hides the compare bar on phones** — `html.mobile .compare-bar { bottom: 6rem !important }` overrides the `bottom-60` the desktop uses to clear the guide panel, which also sits at 6rem, so the z-40 guide panel covers the compare bar entirely.
21. **Auth tablist is not a tablist** — the sign-up/login switch uses `role="tab"` with no tabpanel, no `aria-controls` and no arrow-key handling; the profile menus point `aria-controls` at ids that only exist while expanded. Use plain buttons or a radio group, and drop the dangling `aria-controls`.
22. **Phone theme applies after first paint** — the `html.mobile` class is set in a passive effect, so the first paint uses the desktop palette and no bottom padding. Set it before paint, or key the styles off a media query.
23. **Alert burst on imported draft rows** — every included row is validated on mount, so each field the parser missed fires a `role="alert"` before the user has typed anything. Use `role="status"`, or hold the alert role until the field is touched.

</details>

<details>
<summary>Details</summary>

### Accounts in `localStorage`: one list, one blob per email

`src/lib/account.ts` keeps `kaf-accounts-v1` (a list of `{name, email, salt, hash}`) and one `kaf-user-data-v1:<email>` key per account holding a JSON dump of the entire app state. Google accounts carry an empty hash, which `logIn` uses as the marker to send those users back to the Google button instead of failing them on the password form.

```
AuthPanel / GoogleButton ──signInAs(account)──▶ store
                                                 │
store state changes ──┬─▶ localStorage['kaf-first-card-v1']        (shared, always)
                      └─▶ localStorage['kaf-user-data-v1:<email>'] (while signed in)
signOut() ──▶ initialState() (keeps lang, largeText, entries) ──▶ shared key overwritten
```

The shared key is the problem for a shared phone. It holds the full state including `account`, so a visitor who closes the tab without logging out is still signed in on the next visit, and the profile page then shows their CCRIS facilities and score history without any re-authentication. The UI advises logging out on a shared computer, which is the only mitigation in place. For a prototype whose own copy says "saved on this device only" this is arguably consistent, but the new content behind the session (credit facilities, lender names, arrears counts) is more sensitive than what the app held before.

`hydrate` is where the asymmetry shows. `scores` and `ccris` are filtered element by element against a shape check, `compare.selected` is filtered against known card ids, and then `...parsed` spreads everything else through, including `account`. `Settings.tsx` (`account.name.trim()[0]`), `ProfileOverview` and `MobileHome` (`state.account?.name.trim()`) all assume `name` is a string, so a corrupt or older-format `account` value throws during render and leaves a blank page with no way back other than clearing storage. Treat `account` like the other two: validate it or reset to `null`.

Both writes in that diagram fire on every state change, so each keystroke in the apply wizard or the CCRIS form serialises the entire state twice and writes it synchronously. The shared write predates this change; the account write doubles it, on the devices this release is aimed at. A debounce around the account save would cost nothing.

`saveUserData` catches and discards storage errors with the comment that in-memory state still works. The sign-up path handles the same failure properly (`We could not save your account on this device…`), so the inconsistency is visible in the file: the moment that matters most, the promise on the auth screen that "your answers are saved as you go", is the one that fails quietly.

### Password hashing changes with the page's security context

```ts
if (globalThis.crypto?.subtle) { /* SHA-256 */ }
// Only reached on a page that is not a secure context. Weak, but this is a prototype.
let h = 5381;
for (const b of data) h = ((h << 5) + h + b) | 0;
return `weak-${h}`;
```

`crypto.subtle` is unavailable on an insecure origin, while `crypto.getRandomValues` used by `newSalt` is not, so sign-up succeeds over plain http on a LAN address and stores a `weak-` hash. Nothing records which scheme produced the stored value, and `logIn` just compares strings, so the same account then fails to log in from `https` or `localhost` with the generic "The email or password is not right." That path is likely to be hit precisely because this change is about phones: serving the dev build to a handset over LAN http is the normal way to test it.

The fallback itself is a 32-bit DJB2 loop, so stored hashes are reversible by brute force in milliseconds, and users reuse passwords. Either refuse to create an account when `crypto.subtle` is missing and say why, or store the scheme in the record and re-hash on the next successful login.

Single-round SHA-256 on the secure path is not a password hash either, which the file's own comment acknowledges as the prototype trade-off. It belongs in the same note as the fallback whenever this grows a server.

### Google sign-in trusts the token it is handed

`decodeToken` base64-decodes the JWT payload and hands `name` and `email` to `signInWithGoogle`. There is no signature verification (impossible in the browser), no `aud`/`iss` check, and no nonce, so the sign-in is only as trustworthy as whatever called the callback. The check `p.email_verified === false` rejects an explicitly unverified email but passes a token with no `email_verified` claim at all; `p?.email` being present is the only hard requirement. `GoogleButton` documents all of this in its header comment, and the simulated mode (the default, with no client id) is clearly labelled in the UI as a sample profile.

The practical risk is deployment: setting `VITE_GOOGLE_CLIENT_ID` turns on a button that looks like real Google sign-in and is not one. Worth a build-time guard or a loud banner rather than a comment.

### CCRIS import: facilities merged, dropped, and zero-filled

`parseCcrisLines` starts a new block when a line matches a facility type keyword, but only if the current block already has figures:

```ts
const startsFacility = typeOf(line) !== null && !/^\s*(summary|total)/i.test(line);
if (startsFacility && (!cur || hasFigures(cur))) { cur = [line]; blocks.push(cur); }
else if (cur) { cur.push(line); }
```

Running it on a page whose headings come before the amounts shows what that costs. Two facilities, one with its figures below the second heading:

```
in:  Credit Card / Lender: Bank A / Hire Purchase / Lender: Bank B /
     Approved Amount RM 45,000.00 / Outstanding Balance RM 31,200.00
out: 1 facility → { lender: "Bank A", type: "card", limit: 45000, outstanding: 31200 }
```

Bank A's name, the card type and the hire purchase's amounts end up in one row. A report with a section index listing every facility type up front collapses the same way: the first keyword opens a block, every later keyword is appended, and the first set of figures in the document claims the whole thing. The UI asks the user to check each number, and a wrong number is checkable; a facility that was never offered is not.

The second failure is in line assembly. `itemsToLines` buckets items by `Math.round(it.transform[5] / 3) * 3`, so two items on the same visual row can fall into different buckets:

```
in:  "Outstanding Balance" at y=700.5, "RM 1,800.00" at y=699.4
out: ["Outstanding Balance", "RM 1,800.00"]   // two lines
```

Because `OUT_RE` and friends use `[^\d\n]{0,25}` and never cross a newline, that facility yields no amounts and is discarded by `if (outstanding === null && limit === null) continue`. When every facility is lost the UI does say so; when one of three is lost, nothing is reported and the summary is simply short one debt. A gap-based clustering (compare consecutive y values rather than snapping to a 3-unit grid) removes the whole class of failure.

Third, the upload fills a missing instalment with zero while leaving the other amounts blank:

```ts
limit: fmt(d.limit),            // null → ''  → validation error, user must fill
outstanding: fmt(d.outstanding),// null → ''  → validation error, user must fill
monthly: fmt(d.monthly ?? 0),   // null → '0' → valid, silently wrong
```

`monthly` feeds `totalMonthly` and `debtToIncome`, which is the first number on the summary and the one that drives the "a new card may be harder to get" finding. A facility whose instalment label the regex missed therefore lowers that percentage with no prompt, in a flow built around "check every number". Blank is the honest default.

Two smaller things in the same area: `toAccount` always sets `settled: false` and the parser has no concept of a closed facility, so a report that includes settled accounts imports them as live debt until the user marks each one; and the pending-applications count that drives the "chasing credit" finding is never touched by an import, so it stays at 0 after an upload.

Error mapping is also coarser than the UI suggests. `readPdfLines` only separates `PasswordException` from everything else, so a failed `import('pdfjs-dist')` (first use with no network, or a blocked chunk) surfaces as `unreadable`, whose message is "Download the report from eCCRIS again and try once more." The `%PDF-` magic-byte check ahead of the import gives the common mistake its own specific message; a load failure deserves the same.

The privacy claim on the panel does hold: the file is read locally through `file.arrayBuffer()`, the password lives in component state and is cleared after a successful read, and only the confirmed figures reach the store.

### Score history mixes the bureaus it warns about

`CreditScore` tells the user: "Each bureau has its own scale, so only compare scores from the same one." It then records `source` per entry and never uses it again. `scoreTrend` takes the two newest entries by date whatever their source, so a CTOS reading followed by a RAM Credit reading produces "Down 40 since your last check" in red, and the chart joins them with a single line. Either compute the trend within a source, or suppress the change when the newest two sources differ.

`validateScore` has the mirror-image problem: it hard-codes 300–850 for every entry, including sources whose scale is not CTOS's, and the rejection message is "A score is between 300 and 850. Please check your report." A user reading a different scale off their own report is told their report is wrong.

The chart does not become the only route to the data: it carries `role="img"` with a label naming the latest score and the number of checks, and every reading is repeated in a text list below it.

### Phone shell: two panels at the same offset, and a panel below the fold

A media query (`MOBILE_QUERY = '(max-width: 767px)'`) feeding `useMedia` picks `MobileHeader`/`MobileHome`/`MobileTabBar` and toggles an `html.mobile` class that re-points `--color-cyan-*` to an orange ramp. Restyling the whole app through the palette variables is what lets the two layouts stay independent instead of accumulating `hidden md:block` pairs, but it also means the mobile stylesheet overrides positioning that the components compute, which is where the next two problems come from.

Measured at 375×800 with the walkthrough open and two cards selected:

```
guide panel  y 350 → 704   (z-40)
compare bar  y 502 → 704   (z-30)   ← fully covered
tab bar      y 720 → 788
```

The compare bar carries the "Compare (2/3)" list and the button that opens the table. On desktop it moves to `bottom-60` while the walkthrough is open, specifically to sit above the guide panel; `html.mobile .compare-bar { bottom: 6rem !important }` overrides that unconditionally onto the same 6rem offset the guide panel uses, and the guide wins on z-index. Give the mobile rule the same two-state treatment as the Tailwind classes it overrides. Worth noting separately that even without the walkthrough the compare bar is 202px tall on a phone, and with the 68px tab bar that is a third of the screen.

The new profile page has the opposite problem. At 375px the layout stacks, the left nav (avatar, Overview, the two dropdowns with up to five children each, five settings rows, Log out) measures 744px tall, and the content panel starts at y=744 in an 800px viewport with `scrollY` at 0. Tapping "Credit score" or "CCRIS summary" therefore changes nothing the user can see; focus stays on the nav button and nothing scrolls. On a phone this reads as a dead button. Moving focus to the panel's heading (which also fixes the missing announcement for screen readers) solves both at once.

`MobileHome` drops the `id="page-title"` that every other page carries and uses `id="mh-title"` instead, so `App`'s route-change `document.getElementById('page-title')?.focus()` and the "Skip to content" link both no-op on the phone home — confirmed by querying the rendered page. Phone users land there first, so it is the worst page to lose the focus target on.

Smaller phone notes: the `html.mobile` class is applied in a passive effect, so the first paint on a handset uses the desktop palette and lacks the 6.5rem bottom padding that keeps the tab bar off the content; `largeText` scales `html` font-size, which the rem-based headings follow but the tab bar's `text-xs` labels and fixed `h-16` chrome do not; and the manifest's `"orientation": "portrait"` locks the installed app out of landscape, which is a real constraint for users who mount a phone or type in landscape. UAT-18 does check tap-target sizes, the footer clearing the tab bar, and that the desktop header and timeline are absent.

### Service worker: network-first shell with no status check

```js
if (req.mode === 'navigate') {
  e.respondWith(fetch(req)
    .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
    .catch(() => caches.match('/')));
}
```

The asset branch below it guards with `if (res.ok)` before caching; this one does not. A 500, a 404 or a maintenance page is therefore stored as the offline shell and served to every offline start until a successful navigation replaces it. Add the same `res.ok` check.

Neither branch wraps its cache write in `e.waitUntil`, so the browser is free to terminate the worker between responding and finishing the write — the stale-while-revalidate refresh and the shell update are both best-effort in a way that is invisible when it fails.

`install` precaches `/` and the manifest, and `activate` deletes every other cache then calls `clients.claim()` after `skipWaiting()`. For an already-open tab from the previous build that combination is hostile: the new worker takes control and wipes the cache the old page's assets came from, so any chunk the old page has not loaded yet is fetched from a server that no longer has it. The CCRIS upload is exactly that case, since pdf.js arrives through a dynamic import on first use, and the failure surfaces as the "download the report again" message from the section above. A reload prompt on `controllerchange`, or dropping `clients.claim()`, keeps old tabs coherent.

### Auth panel and profile menu semantics

The sign-up/login switch is a `div role="tablist"` containing two `role="tab"` buttons with `aria-selected`, but there is no element with `role="tabpanel"`, no `aria-controls`, and no arrow-key handling, so assistive tech announces tabs that control nothing. The two modes are really a choice between two forms: two plain buttons with `aria-pressed`, or a radio group, carries the same meaning without the broken contract. In the profile page, both dropdown toggles set `aria-controls` to ids (`settings-menu`, `activity-menu`) that only exist while expanded, which leaves a dangling reference in the collapsed state.

The draft rows from an upload render their validation errors as `role="alert"` on first paint, since every included row is validated immediately. When the parser misses two fields across two facilities that is four alerts firing at once on mount, before the user has typed anything. Rendering them as `role="status"`, or deferring the alert role until the field is touched, keeps the warning without the burst.

Two patterns in here are worth keeping as the pages grow: every destructive button in the facility and score lists gets an accessible name carrying the item it removes (`Remove score 700, 1 Nov 2026`), and each draft row exposes a "Where this came from" disclosure with the PDF lines the guess was made from, which is the right way to make an unreliable parser auditable.

### Test coverage

`scripts/check-logic.ts` adds 20 assertions over the score, summary and parsing helpers, and UAT-12 to UAT-18 drive the account flows end to end, including the Google simulation refusing the password form and a real encrypted PDF read with a wrong password, a right password and a non-PDF. The fixture generator says in its header that its layout is a guess rather than a real BNM report, which is the honest framing for what the parser was built against.

Not tested: a parser input where a facility heading precedes its figures (the merge bug) or where a label and its amount land on different rows (the drop bug) — both are single-line additions to `check-logic.ts` and both currently fail; the `hashPassword` fallback and any cross-context login; the 375px horizontal-overflow sweep (UAT-10) still lists ten routes and not `account`, the densest new page (it does not overflow today — I measured — but it is the page most likely to regress); the walkthrough and compare bar together on a phone; the service worker's behaviour when the server returns an error, and the post-deploy old-tab case; and `hydrate` against a corrupt `account` value.

### Bundled changes

Three unrelated UI changes ride along. The MyKad step in `apply.tsx` gets a framed scan target with corner marks and moves the "Camera not working?" escape hatch inside the card as a secondary button, which is a usability improvement to a step this change otherwise does not touch. The home "Get started" badge switches from `grid place-items-center` with a negative margin to a flex column, fixing the arrow's position. The desktop header reorders the language selector before the new profile link, and `index.html`'s `theme-color` moves from the brand red to the phone orange, which now applies on desktop too. `docs/CCRIS-integration.md` is research rather than code, and the request that prompted it asked for paid, automated CCRIS retrieval. The doc concludes that the report is free from BNM and that automating the fetch would mean holding the user's eCCRIS credentials, and the implemented flow follows that conclusion instead of the original request: the summary links to eCCRIS, says plainly that the site cannot fetch the report, and names the paid agencies as score vendors rather than CCRIS gatekeepers.

</details>

<details>
<summary>Files changed</summary>

| File | What changed |
|---|---|
| `src/lib/account.ts` | new: localStorage accounts, salted hashing, Google sign-in, per-account journey blob, rename/password/delete |
| `src/components/auth.tsx` | new: sign-up/login panel with the tablist switch and decorative artwork |
| `src/components/GoogleButton.tsx` | new: real GIS button or labelled simulation, client-side token decode |
| `src/pages/Account.tsx` | new: route guard that shows the auth panel or the profile |
| `src/pages/Settings.tsx` | new: profile shell, activity and settings dropdowns, name/password/display/reminders/data sections |
| `src/components/ProfileOverview.tsx` | new: card mock, application status, activity list, "coming up" |
| `src/components/CreditScore.tsx` | new: score entry form, trend line, SVG chart, history list |
| `src/lib/score.ts` | new: score validation, sort, trend, chart range and points |
| `src/components/CcrisReport.tsx` | new: eCCRIS guide, summary tiles, findings, per-type table, facility list and form |
| `src/components/CcrisUpload.tsx` | new: PDF picker, password field, editable draft rows, source disclosure |
| `src/lib/ccris.ts` | new: facility validation and the summary/findings engine |
| `src/lib/ccrisPdf.ts` | new: pdf.js loading, line assembly, label-based facility guessing |
| `src/components/mobile.tsx` | new: phone header, floating tab bar, card-style home |
| `src/index.css` | phone palette override and fixed-panel offsets under `html.mobile` |
| `src/App.tsx` | mobile branch for header/home/tab bar, `html.mobile` toggle, `account` route |
| `src/state/store.tsx` | `hydrate` extracted, `signInAs`/`signOut`, per-account save, `largeText` effect |
| `src/state/types.ts` | `account`, `largeText`, `scores`, `ccris`, `ccrisApplications` and their shapes |
| `src/pages/Apply.tsx` | account gate before the wizard, `beginApplication` extracted |
| `src/components/layout.tsx` | `useJourneyGuard` export, profile link in the header, account in the sidebar, compact help button on phones |
| `src/components/apply.tsx` | MyKad scan frame restyle, manual-entry button moved inside the card |
| `src/pages/Home.tsx` | "Get started" badge layout fix |
| `src/components/compare.tsx`, `demo.tsx` | hooks (`compare-bar`, `guide-panel`) for the mobile offsets |
| `src/lib/router.ts`, `src/main.tsx`, `index.html` | `account` route, service worker registration, manifest and iOS meta tags |
| `public/sw.js`, `public/manifest.webmanifest`, `public/icons/*` | offline shell, install metadata, generated icons |
| `scripts/check-logic.ts` | 20 assertions for score, CCRIS summary and PDF parsing |
| `scripts/uat/run.mjs`, `pwa.mjs`, `make-fixtures.mjs`, `fixtures/*` | UAT-12 to UAT-18, PWA checks, generated CCRIS test PDFs |
| `scripts/make-icons.mjs` | icon generation from an inline SVG via Chrome |
| `docs/CCRIS-integration.md`, `docs/UAT.md` | payment/automation research and its conclusion; new UAT rows and manual checks |
| `package.json`, `package-lock.json` | `pdfjs-dist`, `uat:pwa` script |

Full diff: `git diff 248d315 HEAD`

</details>
