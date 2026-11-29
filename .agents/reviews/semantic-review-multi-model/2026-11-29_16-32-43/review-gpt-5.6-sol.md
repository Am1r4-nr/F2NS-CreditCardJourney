# Browser-local accounts, credit reporting tools, mobile shell, and PWA support

This change adds browser-local accounts and profiles, gates the application behind sign-in, and restores each account’s journey from localStorage. It adds manually entered credit-score history plus a CCRIS workflow that parses a user-selected PDF locally and turns reviewed facilities into debt findings. It also replaces the phone home and navigation shell and makes the built site installable and partly available offline. Several paths currently produce misleading financial history, bypass the requested post-auth destination, or leave phone and offline behavior inconsistent.

Watch for: **confirmed** mixed-bureau scores are presented as one trend; **confirmed** the desktop journey stepper still renders on phone routes; **confirmed** the optional Google path trusts decoded token claims without verification; **likely** settling a CCRIS facility erases repayment-history warnings that should remain visible.

**Verdict**: NEEDS_CHANGES

## High-level view

Accounts are device-local records with per-email journey snapshots. **Confirmed:** the account page returns to Home after authentication, but the same form embedded in Apply starts the wizard immediately. **Confirmed:** the optional Google mode upgrades a simulated button into an authentication path without establishing a trusted identity boundary.

Credit-score entries retain their source, but **confirmed:** every source is fed into one chronological chart and delta calculation, contradicting the warning that bureau scales are not comparable. CCRIS balances are separated into open and settled facilities, but **likely:** applying that split to late-payment history lets settlement remove adverse history from the summary.

The CCRIS upload keeps the PDF and password in browser memory and makes the user review extracted fields before saving them. **Likely:** the unbounded parser can exhaust a phone’s resources. **Confirmed:** it has only guessed fixtures for validation, and its lazy PDF bundles are not precached for first use offline.

The phone shell adds a compact header, five-tab bottom bar, and mobile-specific Home. **Confirmed:** the desktop Stepper remains mounted on journey routes, while Mobile Home uses a different heading ID from the focus system, leaving the skip link and route-change focus with no target.

<details>
<summary>Issues (9)</summary>

1. **Apply authentication destination** — **confirmed**: authentication inside Apply opens the wizard instead of returning to Home. Route successful authentication to Home, or explicitly approve and test this exception.
2. **Unverified Google identity claims** — **confirmed**: optional Google mode trusts decoded JWT fields and can select an existing account without server verification. Keep the flow simulated or verify the credential and claims on a backend.
3. **Mixed-bureau score trend** — **confirmed**: CTOS, RAM Credit, and Other entries share one delta and line chart. Partition history and validation by source.
4. **Settled-facility repayment history** — **likely**: marking a facility settled removes its late-month warning along with its debt. Keep settled balances out of debt totals but include report-visible months in repayment findings.
5. **Unbounded PDF parsing** — **likely**: the upload buffers every byte and extracts every page, which can exhaust a phone tab. Enforce file, page, and extracted-text limits before parsing.
6. **Guessed CCRIS fixtures** — **confirmed**: parser coverage uses only synthetic layouts, so actual eCCRIS field boundaries remain unverified. Test redacted real exports or keep the upload explicitly experimental.
7. **Offline PDF first use** — **confirmed**: the service worker does not precache lazy pdf.js chunks, so a fresh installed app reports a local PDF as unreadable offline. Precache the chunks or disclose and detect the online requirement.
8. **Desktop stepper on phone routes** — **confirmed**: the desktop journey timeline still renders above mobile journey pages. Hide it on phones or replace it with a compact mobile progress view.
9. **Broken Mobile Home focus target** — **confirmed**: Mobile Home lacks `#page-title`, so route focus and “Skip to content” have no destination. Use the shared heading ID or fall back to a focusable main element.

</details>

<details>
<summary>Details</summary>

### Account completion and the Google identity boundary

The regular account route implements the requested Home redirect in `src/pages/Account.tsx:8`, while the Apply gate passes an `onDone` callback that calls `beginApplication()` in `src/pages/Apply.tsx:71-73`. **confirmed** — a login or sign-up performed from Apply stays in Apply and opens the wizard instead of going to Home. Route every successful authentication to Home, or document and test an intentional return-to-flow exception.

When `VITE_GOOGLE_CLIENT_ID` is present, `GoogleButton` decodes the JWT payload and accepts an email unless `email_verified` is explicitly false (`src/components/GoogleButton.tsx:38-73`). No signature, audience, issuer, expiry, or nonce is verified, and `signInWithGoogle` accepts any existing local account with the same email (`src/lib/account.ts:106-111`). **confirmed** — setting the environment variable turns the labelled simulation into a path that treats unverified claims as identity. Keep Google mode simulated, or verify the credential on a backend before selecting or creating an account.

### One trend combines incompatible credit-score sources

The form stores `source` with every score and offers CTOS, RAM Credit, and Other (`src/lib/score.ts:10-14`), but `CreditScore` passes the unfiltered `state.scores` array to `scoreTrend`, `sortedScores`, `chartPoints`, and `chartRange` (`src/components/CreditScore.tsx:24-29`). **confirmed** — entering one bureau’s score after another produces an “Up” or “Down” claim and a connected line even though the page says to compare only the same bureau. Group history and deltas by source, or show one selected source at a time; the `Other` option also needs source-specific bounds instead of universal 300–850 validation.

The logic checks use only score entries with `source: 'CTOS'` (`scripts/check-logic.ts:274`). Add interleaved sources and assert that no cross-bureau delta or line segment is produced.

### Settling a facility also clears its late-payment signal

`summariseCcris` builds an `open` subset and uses it for balances, repayments, utilization, late-month totals, and accounts with arrears (`src/lib/ccris.ts:83-101`). **likely** — excluding settled facilities from the rolling 12-month repayment record hides still-relevant arrears as soon as the user presses “Mark settled”; a report with only that facility can show “No open facilities” without a late-payment warning. Keep debt and monthly-payment totals open-only, but calculate repayment-history findings over every facility whose report still carries those months.

The logic test codifies late months “across open facilities” (`scripts/check-logic.ts:292`) and the browser UAT only checks that settling lowers debt. Update both tests to preserve arrears warnings while confirming that settled balances no longer count toward debt.

### PDF parsing has no phone resource budget

`CcrisUpload` reads the entire selected file into an `ArrayBuffer`, and `readPdfLines` walks every page and retains every extracted line (`src/components/CcrisUpload.tsx:39-42`, `src/lib/ccrisPdf.ts:66-70`). **likely** — a very large or malformed PDF can consume enough memory and worker time to freeze or terminate a phone tab before the component can show an error. Reject oversized files before `arrayBuffer()`, cap the page and extracted-text budget, and provide a specific recovery message.

### The parser is tested against its own guessed report format

**confirmed** — the only PDF fixtures are made-up and their layout is explicitly described as a guess in `docs/UAT.md:27`; `docs/CCRIS-integration.md:31` says upload should follow a real redacted report, although the feature is already exposed. A real report may yield no facilities or attach plausible fields to the wrong facility. Validate plain and password-protected redacted eCCRIS exports across current layouts before treating upload as shipped; until then, label the whole feature as experimental rather than only the extracted rows as a draft.

### PDF upload is not available on first use offline

The service worker install precaches only `/` and `/manifest.webmanifest` (`public/sw.js:6`), while pdf.js and its worker are dynamic imports (`src/lib/ccrisPdf.ts:53-54`). **confirmed** — a user can install and open the app offline, select a local PDF, and receive the generic unreadable-file error because the PDF chunks were never cached. Precache the build manifest or at least the PDF reader and worker, or detect offline chunk-load failure and state that first use requires a connection. Extend the PWA UAT to parse a PDF offline from a fresh service-worker installation.

### The phone shell still includes the desktop stepper

`App` chooses `MobileHeader` and `MobileHome` through `isMobile`, but renders `Stepper` solely from `showStepper` (`src/App.tsx:81-84`). **confirmed** — Ready, Compare, Cost, and Apply still show the desktop journey timeline above the phone sheet despite the new bottom tabs. Gate the Stepper with `!isMobile` or supply a compact phone progress component. The UAT step at `scripts/uat/run.mjs:794-797` claims the desktop timeline is absent but checks only the Guide button and `html.mobile`; assert that the stepper is not present on a phone journey route.

### Mobile Home has no target for route focus or the skip link

Both route-change focus and the skip link look only for `#page-title`, and the skip handler always prevents normal `#main` navigation (`src/App.tsx:70-78`). Mobile Home renders its focusable heading as `#mh-title` (`src/components/mobile.tsx:136`). **confirmed** — on phone Home, “Skip to content” does nothing and returning Home does not move focus to the new heading. Give the mobile heading the shared ID, or target the page heading and fall back to a focusable `<main>` before preventing default navigation; add a phone skip-link regression.

</details>

<details>
<summary>File map</summary>

- `docs/CCRIS-integration.md` — documents free eCCRIS access, partnership options, and payment constraints.
- `docs/UAT.md` — extends manual and automated test guidance for accounts, CCRIS, and PWA behavior.
- `index.html` — adds manifest, app icons, and mobile-install metadata.
- `package.json`, `package-lock.json` — add pdf.js and PWA/UAT dependencies and scripts.
- `public/icons/apple-touch-icon.png` — adds the Apple home-screen icon.
- `public/icons/icon-192.png` — adds the 192px install icon.
- `public/icons/icon-512.png` — adds the 512px install icon.
- `public/icons/maskable-512.png` — adds the maskable install icon.
- `public/manifest.webmanifest` — defines standalone PWA identity, scope, colors, and icons.
- `public/sw.js` — adds app-shell and runtime caching.
- `scripts/check-logic.ts` — adds score, CCRIS summary, and PDF parser checks.
- `scripts/make-icons.mjs` — generates PWA icon assets.
- `scripts/uat/fixtures/ccris-locked.pdf` — adds a synthetic password-protected CCRIS fixture.
- `scripts/uat/fixtures/ccris-plain.pdf` — adds a synthetic plain CCRIS fixture.
- `scripts/uat/fixtures/not-a-pdf.pdf` — adds an invalid-file fixture.
- `scripts/uat/make-fixtures.mjs` — generates the synthetic CCRIS PDFs.
- `scripts/uat/pwa.mjs` — checks install metadata, service-worker control, and basic offline navigation.
- `scripts/uat/run.mjs` — adds account, profile, credit-score, CCRIS, upload, and phone scenarios.
- `src/App.tsx` — selects phone or desktop shells and wires the account route.
- `src/components/CcrisReport.tsx` — presents CCRIS guidance, summary, findings, and manual facilities.
- `src/components/CcrisUpload.tsx` — reads PDFs locally and exposes editable extracted facilities.
- `src/components/CreditScore.tsx` — adds score entry, trend chart, history, and guidance.
- `src/components/GoogleButton.tsx` — adds simulated and optional Google Identity Services sign-in.
- `src/components/ProfileOverview.tsx` — assembles card, activity, score, and CCRIS profile views.
- `src/components/apply.tsx` — redesigns the identity scan panel for phone use.
- `src/components/auth.tsx` — adds sign-up/login forms and account disclosure.
- `src/components/compare.tsx` — lifts the comparison bar above phone tabs.
- `src/components/demo.tsx` — lifts the walkthrough above phone tabs.
- `src/components/layout.tsx` — adds profile navigation and mobile-aware help placement.
- `src/components/mobile.tsx` — adds phone header, Home, journey list, and tab bar.
- `src/index.css` — adds mobile theme overrides and fixed-bar spacing.
- `src/lib/account.ts` — implements browser-local accounts, hashes, and per-account data.
- `src/lib/ccris.ts` — validates facilities and computes CCRIS summaries and findings.
- `src/lib/ccrisPdf.ts` — extracts PDF text and guesses facility records.
- `src/lib/router.ts` — adds the account route.
- `src/lib/score.ts` — validates, sorts, trends, and charts score history.
- `src/main.tsx` — registers the production service worker.
- `src/pages/Account.tsx` — routes signed-out users to auth and signed-in users to profile.
- `src/pages/Apply.tsx` — requires an account before starting or resuming the wizard.
- `src/pages/Home.tsx` — adjusts the desktop Home call-to-action alignment.
- `src/pages/Settings.tsx` — adds profile overview, activity menus, settings, and data controls.
- `src/state/store.tsx` — hydrates new state and persists account-specific journeys.
- `src/state/types.ts` — adds account, score, and CCRIS state contracts.

Full diff: `git diff 248d315 HEAD`

</details>
