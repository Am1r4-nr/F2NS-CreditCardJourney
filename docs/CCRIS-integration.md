# Getting a CCRIS report into the app: research and options

Researched 19 Nov 2026. Sources are linked. Items marked **not verified** are things I could not confirm from a public source.

## What the research found

1. **The CCRIS report itself is free.** Bank Negara Malaysia (BNM) gives Malaysians their own report through eCCRIS at no cost, with no limit on how often. Registration is online since Feb 2022 and uses a one-off RM1 transfer that is refunded within 2 working days. eCCRIS runs Monday to Friday, 6 am to midnight. ([RinggitPlus guide](https://ringgitplus.com/en/guides/getting-your-ccris-report-from-bank-negara-malaysia/), [BNM registration guide](https://www.bnm.gov.my/documents/20124/6190098/eCCRIS_Registration_Guide_en.pdf), [BNM eCCRIS announcement](https://www.bnm.gov.my/-/eccris-digital))
2. **Only the person can request their own report.** Not a bank, a guarantor or a family member, except in documented cases (illness, estates) through BNM's eLINK form. The downloaded PDF is password protected and eCCRIS login uses two-factor authentication. ([RinggitPlus guide](https://ringgitplus.com/en/guides/getting-your-ccris-report-from-bank-negara-malaysia/))
3. **What is paid is the credit score, not CCRIS.** CTOS, Credit Bureau Malaysia and Experian are credit reporting agencies registered under the Credit Reporting Agencies Act 2010. They build reports from CCRIS and other sources, add a score, and charge a fee. ([RinggitPlus guide](https://ringgitplus.com/en/guides/getting-your-ccris-report-from-bank-negara-malaysia/)) CTOS lists a paid report on its home page ([ctoscredit.com.my](https://ctoscredit.com.my/)); I did not confirm the current price.
4. **BNM states that borrowers get CCRIS free, and that credit reporting agencies get it only when approved by BNM and with the borrower's consent.** ([BNM CCRIS page](https://www.bnm.gov.my/ccris))
5. **No public developer API for CCRIS or for a consumer credit report.** I found BNM's open-data API specs, which cover product information (credit cards, SME loans, motor insurance), not personal credit data. ([BNM exposure draft](https://www.bnm.gov.my/-/exposure-draft-on-publishing-open-data-using-open-api*-1)) I found no public CTOS, Credit Bureau Malaysia or Experian Malaysia developer portal. **Not verified**: whether a private partner API exists. It would be a commercial agreement with the agency.
6. **Payments are the easy part.** FPX is Malaysia's online-banking payment method. Stripe, Curlec (Razorpay) and Adyen all offer it. FPX is a redirect flow: the customer goes to their bank, returns to your site, and you get a success or failure notice. ([Stripe FPX docs](https://docs.stripe.com/payments/fpx/accept-a-payment), [Curlec](https://curlec.com/payment-gateway/), [Adyen FPX](https://docs.adyen.com/payment-methods/fpx-online-banking-malaysia/api-only))

## What that means for "pay for the full CCRIS report and automate it"

- **Charging users for a CCRIS report is not needed, and probably not wise.** The same data is free from BNM. A user who finds that out will feel misled.
- **Automating the fetch is not possible in a way that is allowed or safe.** The app would need the user's eCCRIS login, their authenticator code and the PDF password. Taking someone's bank-grade credentials to log in as them is the kind of thing a fraud warning tells people never to do, and it would likely break eCCRIS's terms. I recommend against building it.
- **The only fully automatic route is a partnership.** To pull a report through a button, the app would need to become, or partner with, a credit reporting agency or an approved subscriber, with the user's consent. That is a legal and commercial project, not a code change. **Not verified**: the requirements and cost. Ask CTOS, Credit Bureau Malaysia and Experian.

## Options

| Option | What the user does | Cost to the user | Build effort | Notes |
|---|---|---|---|---|
| **A. Guided, free (built)** | Gets the free report from eCCRIS, types the facilities into the app | Free | Done | The app turns the entries into a summary. Honest about the free source. |
| **B. Upload the PDF** (built, as a draft) | Downloads the eCCRIS PDF, enters its password, uploads it | Free | Done | Reads in the browser with pdf.js, so the file never leaves the device. The reader guesses from labels because no real report was available, so the user checks every number before it counts. Needs a redacted real sample to make it accurate. |
| **C. Paid score report resale** | Pays in the app, gets a CTOS-style report | Paid (agency price plus margin) | High | Needs an agreement with the agency and likely a licence review. Then add FPX through Stripe or Curlec. |
| **D. Charge for the summary** | Pays for the app's analysis, not the data | Paid | Low | Possible, but the free tier should stay: a basic summary is the point of this app. |

## Recommended path

1. Keep **A** (done) and add **B** once a real redacted CCRIS PDF is available to test against.
2. If the product needs the credit score, **talk to CTOS and the other agencies first** about a partner arrangement. Do not build payments before knowing what you can legally sell.
3. If you charge for anything, use FPX through Stripe or Curlec, and take payment on a server you control. The prototype has no server, so it cannot take payments safely.

## What would be needed to take payments (when ready)

- A backend (for example a small Node service) that creates the payment session with a secret key. The key must never be in the browser.
- A webhook endpoint that confirms the payment before the app unlocks anything.
- Real accounts with email verification, a database, and a privacy notice covering credit data under PDPA.
- A merchant account approved by the gateway (business registration and bank details).
