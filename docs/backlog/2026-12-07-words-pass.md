# Words pass: Skylings (2026-12-07)

Branch `claude/rename-words`. Owner's yes 2026-12-07 (no longer waits for the domain flip). The app is **Skylings**; **LifeFlow** is the company ("Skylings by LifeFlow"). The naming rule is in `docs/marketing/WORDS.md` and CLAUDE.md's first ground rule.

## What is left on purpose

"LifeFlow" left in `src` and `public/sw.js`, by reading each:

- 9 code lines outside HQ and Admin, all internal names: `LifeFlowApp` (the iPhone shell's user agent, `lib/shell-route.ts`, `lib/push-client.ts`), `LifeFlow desktop` and `LifeFlow iPhone` (sign-in grants' user agents), `LifeFlow-for-Mac.zip` (the download's file name), plus "Skylings by LifeFlow" on the front page's footer and the legal pages' company lines (the guard allows exactly that phrase).
- 134 comment lines (never read by a person) and 2 CSS comments.
- HQ and Admin files (`LifeFlow HQ`, the company's own tool): 20 files, not scanned by the guard.
- Not changed by design: the `lifeflow://` scheme, `lf_` cookies, `lifeflow-*` image file names, `lifeflow-offline` storage, download file names `lifeflow-export-*.json`, `lifeflow-transactions-*.csv`, `lifeflow-backup-codes.txt`, `application/x-lifeflow-item`.

The guard: `tests/unit/rename-words.test.ts` (allow-list in its header), plus `landing.spec.ts` and `assistant-name.spec.ts`, which fail on a visible "LifeFlow" that is not "Skylings by LifeFlow" and on "the Skylings" or "a Skylings".

## Images that spell LifeFlow (not redrawn)

`public/brand/lifeflow-social.png` (the share card: wordmark and "Your whole life, in flow."), and the wordmark in `public/brand/lifeflow-*` marks if they carry letters; `public/screenshots/today-wide.png` and its phone twin (the store screenshots may show the old name); `scripts/brand-icons.ts` `socialSvg()` draws the card text. Page titles and the share text already say Skylings, so the card now disagrees with its own title until it is redrawn.

## Still saying lifeflowweb.com to a person (left for the flip)

Instagram `@lifeflowweb` (landing footer; owner keeps), `src/app/layout.tsx` and `youre-in.ts` and the waitlist page fall back to `https://lifeflowweb.com` only when `APP_URL` is unset. No visible page text says the address. The `EMAIL_FROM` display name is an environment setting: `.env.example` now reads `Skylings <...>`; **production's `EMAIL_FROM` must be changed by the owner** (addresses stay on lifeflowweb.com until the flip).

## Privacy page and Apple Health

`docs/legal/2026-12-06-privacy-health-lines.md` is already in the page on main (Apple Health bullet, the OpenAI paragraph, the no-advertisers sentence), checked; nothing to add. "Last updated" moved to December 7, 2026.

## For the owner or counsel

- Terms and privacy now say "Skylings by LifeFlow, which is run by {operator}"; no LLC is named. Counsel's read is still open (PLAN section 9). Google's consent screen, Apple's privacy answers and the Plaid Link name (`client_name`, now "Skylings") must match.
- The two-step issuer ("Skylings") and the passkey name (`rpName`) are wording only; existing authenticator entries keep their old label.
- Who acts: the app's lines keep "Skylings" where the product is meant (what it connects to, limits, legal). I did not rewrite proactive notices; they already speak through the person's skyling (`lib/jarvis-voice.ts`).

## Every changed string (244 code lines; comments and tests left out)

### Emails and service messages (20)

| File | Old | New |
|---|---|---|
| `src/server/services/admin.ts` | throw new AdminError("The link must start with / (a page in LifeFlow) or https://."); | throw new AdminError("The link must start with / (a page in Skylings) or https://."); |
| `src/server/services/ai-ceiling.ts` | const subject = `LifeFlow: AI spending is at ${top}% of the ${p.name}'s ceiling`; | const subject = `Skylings: AI spending is at ${top}% of the ${p.name}'s ceiling`; |
| `src/server/services/calendar-merge.ts` | manual: "LifeFlow", | manual: "Skylings", |
| `src/server/services/calendar-merge.ts` | jarvis: "LifeFlow", | jarvis: "Skylings", |
| `src/server/services/calendar-merge.ts` | import: "LifeFlow", | import: "Skylings", |
| `src/server/services/calendar-merge.ts` | demo: "LifeFlow", | demo: "Skylings", |
| `src/server/services/calendar-merge.ts` | export const sourceLabel = (source: string) => SOURCE_LABELS[source] ?? "LifeFlow"; | export const sourceLabel = (source: string) => SOURCE_LABELS[source] ?? "Skylings"; |
| `src/server/services/email-confirm.ts` | subject: `${code} is your LifeFlow confirmation code`, | subject: `${code} is your Skylings confirmation code`, |
| `src/server/services/email-confirm.ts` | text: `Your LifeFlow code is ${code}.\n\nIt works once, for 10 minutes. If you didn't ask for it, you can ignore this email.`, | text: `Your Skylings code is ${code}.\n\nIt works once, for 10 minutes. If you didn't ask for it, you can ignore this email.`, |
| `src/server/services/email-confirm.ts` | html: `<p>Your LifeFlow code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It works once, for 10 minutes. If you didn't ask for it, you can ignore this email.</p>`, | html: `<p>Your Skylings code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It works once, for 10 minutes. If you didn't ask for it, you can ignore this email.</p>`, |
| `src/server/services/error-reports.ts` | const text = `${what} in LifeFlow (${e.source}).\n\nWhere: ${e.route}\nWhat: ${e.message}${e.digest ? `\nRef: ${e.digest}` : ""}\n\nNo personal details are included.`; | const text = `${what} in Skylings (${e.source}).\n\nWhere: ${e.route}\nWhat: ${e.message}${e.digest ? `\nRef: ${e.digest}` : ""}\n\nNo personal details are included.`; |
| `src/server/services/error-reports.ts` | subject: `LifeFlow: ${what.toLowerCase()} on ${e.route}`, | subject: `Skylings: ${what.toLowerCase()} on ${e.route}`, |
| `src/server/services/feedback.ts` | subject: `LifeFlow ${LABEL[d.kind].toLowerCase()}: ${firstLine}`, | subject: `Skylings ${LABEL[d.kind].toLowerCase()}: ${firstLine}`, |
| `src/server/services/inbox/index.ts` | subject: `Your LifeFlow code: ${code}`, | subject: `Your Skylings code: ${code}`, |
| `src/server/services/inbox/index.ts` | text: `Enter ${code} in LifeFlow to let this address forward emails to LifeFlow, where your skyling files them. It works for 15 minutes. If you didn't ask for this, ignore this email.`, | text: `Enter ${code} in Skylings to let this address forward emails to Skylings, where your skyling files them. It works for 15 minutes. If you didn't ask for this, ignore this email.`, |
| `src/server/services/inbox/index.ts` | html: `<p>Enter <b>${code}</b> in LifeFlow to let this address forward emails to LifeFlow, where your skyling files them. It works for 15 minutes.</p><p>If you didn't ask for this, ignore this email.</p>`, | html: `<p>Enter <b>${code}</b> in Skylings to let this address forward emails to Skylings, where your skyling files them. It works for 15 minutes.</p><p>If you didn't ask for this, ignore this email.</p>`, |
| `src/server/services/integrations.ts` | "Read-only bank, card, loan and investment data: balances, transactions, holdings, interest rates. LifeFlow never sees bank passwords and can't move money.", | "Read-only bank, card, loan and investment data: balances, transactions, holdings, interest rates. Skylings never sees bank passwords and can't move money.", |
| `src/server/services/proactive/respond.ts` | text: `Recorded ${usd(a.cents)} toward your goal. (LifeFlow doesn't move money; set it aside in your bank too.)`, | text: `Recorded ${usd(a.cents)} toward your goal. (Skylings doesn't move money; set it aside in your bank too.)`, |
| `src/server/services/youre-in.ts` | const text = `${hi}\n\nYour spot came up. Your sky is ready.\n\nOpen LifeFlow: ${p.url}\n\nI'm ${p.skyling}, your skyling. See you inside.\n\n${tip}`; | const text = `${hi}\n\nYour spot came up. Your sky is ready.\n\nOpen Skylings: ${p.url}\n\nI'm ${p.skyling}, your skyling. See you inside.\n\n${tip}`; |
| `src/server/services/youre-in.ts` | `<p><a href="${esc(p.url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#f5a623;color:#1b2a41;font-weight:600;text-decoration:none">Open LifeFlow</a></p>` + | `<p><a href="${esc(p.url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#f5a623;color:#1b2a41;font-weight:600;text-decoration:none">Open Skylings</a></p>` + |

### Front page (10)

| File | Old | New |
|---|---|---|
| `src/app/landing/page.tsx` | title: { absolute: "LifeFlow: Your whole life, in flow." }, | title: { absolute: "Skylings: a day planner for students with classes, shifts and money" }, |
| `src/app/landing/page.tsx` | q: "Can LifeFlow move my money?", | q: "Can Skylings move my money?", |
| `src/app/landing/page.tsx` | a: "No. Bank connections are read-only. LifeFlow shows what you spent and what's coming in, and it can't make payments or transfers.", | a: "No. Bank connections are read-only. Skylings shows what you spent and what's coming in, and it can't make payments or transfers.", |
| `src/app/landing/page.tsx` | a: "The App Store app is on the way. Today you can open LifeFlow in Safari and add it to your Home Screen, and it works like an app.", | a: "The App Store app is on the way. Today you can open Skylings in Safari and add it to your Home Screen, and it works like an app.", |
| `src/app/landing/page.tsx` | {inviter.firstName} invited you to LifeFlow. | {inviter.firstName} invited you to Skylings. |
| `src/app/landing/page.tsx` | <em className="lf-clip-text bg-gradient-to-r from-dawn-cream to-dawn-2 bg-clip-text text-transparent">LifeFlow sees all of it.</em> | <em className="lf-clip-text bg-gradient-to-r from-dawn-cream to-dawn-2 bg-clip-text text-transparent">Skylings sees all of it.</em> |
| `src/app/landing/page.tsx` | LifeFlow shows your whole life on one simple sky. It connects to the apps you already use, shows what&apos;s coming and what&apos;s done, and | Skylings shows your whole life on one simple sky. It connects to the apps you already use, shows what&apos;s coming and what&apos;s done, and |
| `src/app/landing/page.tsx` | trademarks of the Microsoft group of companies. Apple and Apple Health are trademarks of Apple Inc. Plaid is a trademark of Plaid Inc. LifeFlow | trademarks of the Microsoft group of companies. Apple and Apple Health are trademarks of Apple Inc. Plaid is a trademark of Plaid Inc. Skylings |
| `src/app/landing/page.tsx` | aria-label="LifeFlow on Instagram (@lifeflowweb)" | aria-label="Skylings on Instagram (@lifeflowweb)" |
| `src/app/landing/page.tsx` | <p>© 2026 LifeFlow</p> | <p>© 2026 Skylings by LifeFlow</p> |

### Legal pages (50)

| File | Old | New |
|---|---|---|
| `src/app/(legal)/integrity/page.tsx` | description: "How LifeFlow's skyling helps students learn without doing their graded work.", | description: "How your skyling helps students learn without doing their graded work.", |
| `src/app/(legal)/integrity/page.tsx` | LifeFlow helps students stay on top of school, work and money. Its skyling is a coach, not a ghostwriter. These rules are always on, in every class, and | Skylings helps students stay on top of school, work and money. Its skyling is a coach, not a ghostwriter. These rules are always on, in every class, and |
| `src/app/(legal)/integrity/page.tsx` | switches to coach mode for that request: it says so in one sentence and offers real help instead. Every update to LifeFlow is checked against a test set | switches to coach mode for that request: it says so in one sentence and offers real help instead. Every update to Skylings is checked against a test set |
| `src/app/(legal)/integrity/page.tsx` | of honest requests and attempts to get work done, and it must pass before it ships. LifeFlow never trains shared AI models on student data. | of honest requests and attempts to get work done, and it must pass before it ships. Skylings never trains shared AI models on student data. |
| `src/app/(legal)/legal-brand.tsx` | /** The mark with its name. The Support page already speaks as Skylings; the other legal pages say LifeFlow until the one planned rename. */ | /** The mark with its name: the product, Skylings (the company line, "Skylings by LifeFlow", is in the legal text and the footer). */ |
| `src/app/(legal)/legal-brand.tsx` | const path = usePathname(); | return <BrandLockup markClassName="h-9 w-9" name="Skylings" />; |
| `src/app/(legal)/privacy/page.tsx` | export const metadata: Metadata = { title: "Privacy Policy", description: "How LifeFlow collects, uses, protects and deletes your information." }; | export const metadata: Metadata = { title: "Privacy Policy", description: "How Skylings collects, uses, protects and deletes your information." }; |
| `src/app/(legal)/privacy/page.tsx` | LifeFlow is a personal organizer for your money, school, work, schedule, health and notes, with a built-in AI character, your skyling. LifeFlow is run | Skylings is a personal organizer for your money, school, work, schedule, health and notes, with a built-in AI character, your skyling. Skylings is run |
| `src/app/(legal)/privacy/page.tsx` | by {l.operator}. Where this policy says &quot;we&quot; or &quot;us&quot;, it means LifeFlow. This policy explains what information we collect, why, who | by {l.operator}. Where this policy says &quot;we&quot; or &quot;us&quot;, it means Skylings by LifeFlow. This policy explains what information we |
| `src/app/(legal)/privacy/page.tsx` | we share it with, how long we keep it, and the choices you have. We wrote it to match how the app actually works. | collect, why, who we share it with, how long we keep it, and the choices you have. We wrote it to match how the app actually works. |
| `src/app/(legal)/privacy/page.tsx` | <li>We collect what you put into LifeFlow and what you choose to connect. We use it only to run LifeFlow for you.</li> | <li>We collect what you put into Skylings and what you choose to connect. We use it only to run Skylings for you.</li> |
| `src/app/(legal)/privacy/page.tsx` | two-step sign-in, we store an encrypted authenticator secret and hashed backup codes. When you set up LifeFlow we ask for your birthday, to confirm | two-step sign-in, we store an encrypted authenticator secret and hashed backup codes. When you set up Skylings we ask for your birthday, to confirm |
| `src/app/(legal)/privacy/page.tsx` | <li>To provide LifeFlow: showing your day, plans and finances, and letting your skyling read and update your records when you ask.</li> | <li>To provide Skylings: showing your day, plans and finances, and letting your skyling read and update your records when you ask.</li> |
| `src/app/(legal)/privacy/page.tsx` | <li>To communicate with you about your account or important changes to LifeFlow.</li> | <li>To communicate with you about your account or important changes to Skylings.</li> |
| `src/app/(legal)/privacy/page.tsx` | skyling, and the rest of LifeFlow keeps working. | skyling, and the rest of Skylings keeps working. |
| `src/app/(legal)/privacy/page.tsx` | conversation history is stored in your LifeFlow account, not with OpenAI. | conversation history is stored in your account, not with OpenAI. |
| `src/app/(legal)/privacy/page.tsx` | anything outside LifeFlow, such as an email. | anything outside Skylings, such as an email. |
| `src/app/(legal)/privacy/page.tsx` | LifeFlow&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "} | Skylings&apos; use and transfer to any other app of information received from Google APIs will adhere to the{" "} |
| `src/app/(legal)/privacy/page.tsx` | , including the Limited Use requirements. Specifically, we use Google data only to provide the features you use in LifeFlow; we do not transfer it to | , including the Limited Use requirements. Specifically, we use Google data only to provide the features you use in Skylings; we do not transfer it to |
| `src/app/(legal)/privacy/page.tsx` | If you connect Canvas, LifeFlow reads your active classes and assignments (names, due dates, points and links) with an access token you create. The | If you connect Canvas, Skylings reads your active classes and assignments (names, due dates, points and links) with an access token you create. The |
| `src/app/(legal)/privacy/page.tsx` | token is stored encrypted and you can disconnect at any time. LifeFlow never submits work, posts or changes anything in Canvas, and uses this data only | token is stored encrypted and you can disconnect at any time. Skylings never submits work, posts or changes anything in Canvas, and uses this data only |
| `src/app/(legal)/privacy/page.tsx` | We share information only with service providers that help us run LifeFlow, under contracts that limit their use of it, and only as needed. Each of them | We share information only with service providers that help us run Skylings, under contracts that limit their use of it, and only as needed. Each of them |
| `src/app/(legal)/privacy/page.tsx` | <strong>Connections:</strong> disconnect Google or revoke the Apple Health shortcut at any time. You can also remove LifeFlow&apos;s access from your | <strong>Connections:</strong> disconnect Google or revoke the Apple Health shortcut at any time. You can also remove access for Skylings from your |
| `src/app/(legal)/privacy/page.tsx` | LifeFlow is not intended for children under 13, and we do not knowingly collect personal information from them. We ask for a birthday when an account is | Skylings is not intended for children under 13, and we do not knowingly collect personal information from them. We ask for a birthday when an account is |
| `src/app/(legal)/privacy/page.tsx` | <p>LifeFlow is operated from the United States and your information is processed and stored in the United States.</p> | <p>Skylings is operated from the United States and your information is processed and stored in the United States.</p> |
| `src/app/(legal)/terms/page.tsx` | export const metadata: Metadata = { title: "Terms of Use", description: "The terms for using LifeFlow." }; | export const metadata: Metadata = { title: "Terms of Use", description: "The terms for using Skylings." }; |
| `src/app/(legal)/terms/page.tsx` | These Terms of Use (&quot;Terms&quot;) are an agreement between you and LifeFlow, which is run by {l.operator}. Where these Terms say &quot;we&quot; or | These Terms of Use (&quot;Terms&quot;) are an agreement between you and Skylings by LifeFlow, which is run by {l.operator}. Where these Terms say |
| `src/app/(legal)/terms/page.tsx` | &quot;us&quot;, they mean LifeFlow. By creating an account or using LifeFlow, you agree to these Terms and to our{" "} | &quot;we&quot; or &quot;us&quot;, they mean Skylings by LifeFlow. By creating an account or using Skylings, you agree to these Terms and to our{" "} |
| `src/app/(legal)/terms/page.tsx` | <Link href="/privacy">Privacy Policy</Link>. If you do not agree, do not use LifeFlow. | <Link href="/privacy">Privacy Policy</Link>. If you do not agree, do not use Skylings. |
| `src/app/(legal)/terms/page.tsx` | <h2>1. Who can use LifeFlow</h2> | <h2>1. Who can use Skylings</h2> |
| `src/app/(legal)/terms/page.tsx` | You must be at least 13 years old. If you are under the age of majority where you live, you may use LifeFlow only with the permission of a parent or | You must be at least 13 years old. If you are under the age of majority where you live, you may use Skylings only with the permission of a parent or |
| `src/app/(legal)/terms/page.tsx` | <h2>3. What LifeFlow does</h2> | <h2>3. What Skylings does</h2> |
| `src/app/(legal)/terms/page.tsx` | LifeFlow helps you organize your finances, school, work, schedule, health information and notes, and includes your skyling, an AI character that can | Skylings helps you organize your finances, school, work, schedule, health information and notes, and includes your skyling, an AI character that can |
| `src/app/(legal)/terms/page.tsx` | sending anything outside LifeFlow, such as an email. You are responsible for reviewing and approving those actions. | sending anything outside Skylings, such as an email. You are responsible for reviewing and approving those actions. |
| `src/app/(legal)/terms/page.tsx` | LifeFlow and its skyling provide general information and organization tools. They are{" "} | Skylings and its skyling provide general information and organization tools. They are{" "} |
| `src/app/(legal)/terms/page.tsx` | <strong>not financial, investment, tax, legal, medical or mental health advice</strong>, and LifeFlow is not a medical device. LifeFlow does not move | <strong>not financial, investment, tax, legal, medical or mental health advice</strong>, and Skylings is not a medical device. Skylings does not move |
| `src/app/(legal)/terms/page.tsx` | When you connect a third-party service, you authorize LifeFlow to access the information described when you connect it, and your use of that service | When you connect a third-party service, you authorize Skylings to access the information described when you connect it, and your use of that service |
| `src/app/(legal)/terms/page.tsx` | If you add your mobile number in Settings, LifeFlow texts you a sign-up code and your skyling&apos;s replies to the messages you send. Message frequency | If you add your mobile number in Settings, Skylings texts you a sign-up code and your skyling&apos;s replies to the messages you send. Message frequency |
| `src/app/(legal)/terms/page.tsx` | You own the information you put into LifeFlow and the information you connect. You give us permission to store, process and display it only as needed to | You own the information you put into Skylings and the information you connect. You give us permission to store, process and display it only as needed to |
| `src/app/(legal)/terms/page.tsx` | provide LifeFlow to you, including sending relevant parts to our service providers as described in the Privacy Policy. This permission ends when you | provide Skylings to you, including sending relevant parts to our service providers as described in the Privacy Policy. This permission ends when you |
| `src/app/(legal)/terms/page.tsx` | <li>Use LifeFlow for anything illegal, harmful or fraudulent, or to harass anyone.</li> | <li>Use Skylings for anything illegal, harmful or fraudulent, or to harass anyone.</li> |
| `src/app/(legal)/terms/page.tsx` | <li>Probe, scan or test LifeFlow&apos;s security without permission, or interfere with its operation, including by automated or excessive requests.</li> | <li>Probe, scan or test the security of Skylings without permission, or interfere with its operation, including by automated or excessive requests.</li> |
| `src/app/(legal)/terms/page.tsx` | <li>Copy, resell or reverse engineer LifeFlow, except as the law allows.</li> | <li>Copy, resell or reverse engineer Skylings, except as the law allows.</li> |
| `src/app/(legal)/terms/page.tsx` | LifeFlow is currently free to use. If we introduce paid plans, we will describe the price and terms before you are charged, and you will only be charged | Skylings is currently free to use. If we introduce paid plans, we will describe the price and terms before you are charged, and you will only be charged |
| `src/app/(legal)/terms/page.tsx` | You can stop using LifeFlow and delete your account at any time from Settings. We may suspend or end your access if you seriously or repeatedly break | You can stop using Skylings and delete your account at any time from Settings. We may suspend or end your access if you seriously or repeatedly break |
| `src/app/(legal)/terms/page.tsx` | LifeFlow is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent allowed by law, we disclaim all warranties, express or | Skylings is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent allowed by law, we disclaim all warranties, express or |
| `src/app/(legal)/terms/page.tsx` | implied, including warranties of merchantability, fitness for a particular purpose, accuracy and non-infringement. We do not promise that LifeFlow will | implied, including warranties of merchantability, fitness for a particular purpose, accuracy and non-infringement. We do not promise that Skylings will |
| `src/app/(legal)/terms/page.tsx` | profits, data or opportunities, arising from your use of LifeFlow. Our total liability for any claim relating to LifeFlow is limited to the greater of | profits, data or opportunities, arising from your use of Skylings. Our total liability for any claim relating to Skylings is limited to the greater of |
| `src/app/(legal)/terms/page.tsx` | If you use LifeFlow in violation of these Terms or the law, you agree to cover reasonable losses and costs we incur from claims by others resulting from | If you use Skylings in violation of these Terms or the law, you agree to cover reasonable losses and costs we incur from claims by others resulting from |
| `src/app/(legal)/terms/page.tsx` | you keep using LifeFlow after changes take effect, you accept the updated Terms. | you keep using Skylings after changes take effect, you accept the updated Terms. |

### Limit and plan messages (3)

| File | Old | New |
|---|---|---|
| `src/server/billing.ts` | return `You've used ${span} ${limit} ${what}. While LifeFlow is in testing, everyone gets ${limit} a ${period}. More open up ${opensOn ? `on ${opensOn}` : `in ${when}`}.`; | return `You've used ${span} ${limit} ${what}. While Skylings is in testing, everyone gets ${limit} a ${period}. More open up ${opensOn ? `on ${opensOn}` : `in ${when}`}.`; |
| `src/server/billing.ts` | ? `You've reached this month's skyling limit while LifeFlow is in testing. It opens up again on ${opensOn}. Everything else in the app keeps working.` | ? `You've reached this month's skyling limit while Skylings is in testing. It opens up again on ${opensOn}. Everything else in the app keeps working.` |
| `src/server/billing.ts` | if (!isPro(user)) throw new HttpError(402, `${PRO_FEATURES[feature]} is part of LifeFlow Pro. Upgrade in Settings → Plan.`); | if (!isPro(user)) throw new HttpError(402, `${PRO_FEATURES[feature]} is part of Skylings Pro. Upgrade in Settings → Plan.`); |

### Mac app screens (9)

| File | Old | New |
|---|---|---|
| `src/app/desktop/layout.tsx` | export const metadata: Metadata = { title: "LifeFlow", robots: { index: false, follow: false } }; | export const metadata: Metadata = { title: "Skylings", robots: { index: false, follow: false } }; |
| `src/components/desktop/bridge.ts` | armMic: async () => ({ ok: false, reason: "Update LifeFlow for Mac to talk out loud." }), | armMic: async () => ({ ok: false, reason: "Update Skylings for Mac to talk out loud." }), |
| `src/components/desktop/desktop-clock.tsx` | aria-label="Open in LifeFlow" | aria-label="Open in Skylings" |
| `src/components/desktop/desktop-clock.tsx` | title="Open in LifeFlow" | title="Open in Skylings" |
| `src/components/desktop/skyling-window.tsx` | if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in LifeFlow's settings first, then talk.`); | if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in Settings first, then talk.`); |
| `src/components/desktop/skyling-window.tsx` | if (!mic.ok) return setVoiceNote(mic.reason ?? "Microphone access is off for LifeFlow."); | if (!mic.ok) return setVoiceNote(mic.reason ?? "Microphone access is off for Skylings."); |
| `src/components/desktop/skyling-window.tsx` | if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in LifeFlow's settings first, then talk.`); | if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in Settings first, then talk.`); |
| `src/components/desktop/skyling-window.tsx` | setVoiceNote("Allow your skyling to use AI in LifeFlow's settings first, then ask it to look."); | setVoiceNote("Allow your skyling to use AI in Settings first, then ask it to look."); |
| `src/components/desktop/skyling-window.tsx` | A new version of LifeFlow is ready. Right-click me and choose Update LifeFlow. | A new version of Skylings is ready. Right-click me and choose Update Skylings. |

### Manifest (3)

| File | Old | New |
|---|---|---|
| `src/app/manifest.ts` | name: "LifeFlow", | name: "Skylings", |
| `src/app/manifest.ts` | short_name: "LifeFlow", | short_name: "Skylings", |
| `src/app/manifest.ts` | { src: "/screenshots/today-wide.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "LifeFlow on a computer" }, | { src: "/screenshots/today-wide.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "Skylings on a computer" }, |

### Other app text (28)

| File | Old | New |
|---|---|---|
| `.env.example` | EMAIL_FROM=LifeFlow <no-reply@example.com> | EMAIL_FROM=Skylings <no-reply@example.com> |
| `src/app/(app)/finances/accounts/account-row.tsx` | <PixelIcon name="hide" className="h-4 w-4" aria-hidden /> Don&apos;t use in LifeFlow | <PixelIcon name="hide" className="h-4 w-4" aria-hidden /> Don&apos;t use in Skylings |
| `src/app/(app)/finances/accounts/page.tsx` | note={`${GENERAL_INFO} LifeFlow never trades or moves money.`} | note={`${GENERAL_INFO} Skylings never trades or moves money.`} |
| `src/app/(app)/finances/accounts/page.tsx` | <section aria-label="Not used in LifeFlow" className="flex flex-col gap-2"> | <section aria-label="Not used in Skylings" className="flex flex-col gap-2"> |
| `src/app/(app)/finances/accounts/page.tsx` | <h2 className="font-display text-[1.3125rem] leading-tight font-medium tracking-tight">Not used in LifeFlow</h2> | <h2 className="font-display text-[1.3125rem] leading-tight font-medium tracking-tight">Not used in Skylings</h2> |
| `src/app/(app)/finances/actions.ts` | return use ? `${r.name} is back in LifeFlow.` : `${r.name} is off. Its bank transactions were removed from LifeFlow.`; | return use ? `${r.name} is back in Skylings.` : `${r.name} is off. Its bank transactions were removed from Skylings.`; |
| `src/app/(app)/goals/money-goal-card.tsx` | <p className="text-xs text-muted">LifeFlow records it here; move the money in your bank app.</p> | <p className="text-xs text-muted">Skylings records it here; move the money in your bank app.</p> |
| `src/app/(app)/jarvis/memory/section.tsx` | These numbers are yours alone; they never include what you said. Conversations are stored in your LifeFlow database and sent to the AI provider | These numbers are yours alone; they never include what you said. Conversations are stored with your account and sent to the AI provider only to |
| `src/app/(app)/jarvis/memory/section.tsx` | only to answer you, with provider-side storage turned off. | answer you, with provider-side storage turned off. |
| `src/app/api/apple-health/ingest/route.ts` | const NO_KEY = "Invalid or revoked key. Create a new one in LifeFlow Settings, Integrations."; | const NO_KEY = "Invalid or revoked key. Create a new one in Skylings Settings, Integrations."; |
| `src/app/api/hq/report/route.ts` | "Unknown or missing type (checkin, mission, approval, activity, brief, content, growth, metrics, say, room, goal, note, spend, import).", | "Unknown or missing type (checkin, mission, approval, activity, brief, content, metrics, say, room, goal, note, spend, import).", |
| `src/app/api/integrations/google/start/route.ts` | import { canConnect } from "@/server/billing"; | import { isPro } from "@/server/billing"; |
| `src/app/api/integrations/google/start/route.ts` | if (!canConnect(user, "google", req.headers.get("user-agent"))) return NextResponse.redirect(new URL("/settings/plan?need=google", req.url)); | if (!isPro(user)) return NextResponse.redirect(new URL("/settings/plan?need=google", req.url)); |
| `src/app/api/integrations/microsoft/start/route.ts` | import { canConnect } from "@/server/billing"; | import { isPro } from "@/server/billing"; |
| `src/app/api/integrations/microsoft/start/route.ts` | if (!canConnect(user, "microsoft", req.headers.get("user-agent"))) return NextResponse.redirect(new URL("/settings/plan?need=microsoft", req.url)); | if (!isPro(user)) return NextResponse.redirect(new URL("/settings/plan?need=microsoft", req.url)); |
| `src/app/api/integrations/plaid/link-token/route.ts` | import { canConnect, requirePro } from "@/server/billing"; | import { requirePro } from "@/server/billing"; |
| `src/app/api/integrations/plaid/link-token/route.ts` | if (!canConnect(user, "bank", req.headers.get("user-agent"))) requirePro(user, "bank"); | requirePro(user, "bank"); |
| `src/app/api/jarvis/chat/route.ts` | `You've used today's ${FREE_JARVIS_PER_DAY} free messages. LifeFlow Pro has a much bigger daily allowance (Settings → Plan).`, | `You've used today's ${FREE_JARVIS_PER_DAY} free messages. Skylings Pro has a much bigger daily allowance (Settings → Plan).`, |
| `src/app/hq-sign-in/hq-sign-in-form.tsx` | Sign in on LifeFlow instead | Sign in on Skylings instead |
| `src/hq/ui/hq.css` | .hq-team-main, | .hq-team-main { |
| `src/hq/ui/hq.css` | .hq-one[data-page="team"] > .hq-one-main, | .hq-one[data-page="team"] > .hq-one-main { |
| `src/hq/ui/page-tabs.tsx` | * HQ's pages (owner, 2026-11-30): Home, where he runs the business, Team, one swipe to the side, and Growth (2026-12-07), one more. The words on the | * HQ's two pages (owner, 2026-11-30): Home, where he runs the business, and Team, one swipe to the side. The words on the |
| `src/hq/ui/page-tabs.tsx` | export function PageTabs({ page, needs, working = null }: { page: "home" \| "team" \| "growth"; needs: number; working?: number \| null }) { | export function PageTabs({ page, needs, working = null }: { page: "home" \| "team"; needs: number; working?: number \| null }) { |
| `src/hq/ui/page-tabs.tsx` | // Team sits to the right of Home and Growth to the right of Team: a finger moving left brings the next one in, moving right goes back. | // Team sits to the right of Home: a finger moving left brings it in, moving right goes back. |
| `src/hq/ui/page-tabs.tsx` | const at = PAGES.indexOf(page); | if (dx < 0 && page === "home") router.push("/hq/team"); |
| `src/hq/ui/page-tabs.tsx` | const to = PAGES[at + (dx < 0 ? 1 : -1)]; | if (dx > 0 && page === "team") router.push("/hq"); |
| `src/server/integrations/plaid.ts` | client_name: "LifeFlow", | client_name: "Skylings", |
| `src/server/integrations/twilio.ts` | return text.length <= max ? text : `${text.slice(0, max - 40).trimEnd()}… (open LifeFlow for the rest)`; | return text.length <= max ? text : `${text.slice(0, max - 40).trimEnd()}… (open Skylings for the rest)`; |

### Page titles and metadata (8)

| File | Old | New |
|---|---|---|
| `src/app/layout.tsx` | title: { default: "LifeFlow", template: "%s · LifeFlow" }, | title: { default: "Skylings", template: "%s · Skylings" }, |
| `src/app/layout.tsx` | "LifeFlow puts your calendar, tasks, schedules, money, goals, habits and health on one calm sky, with a little skyling who keeps an eye on your day.", | "Skylings puts your calendar, tasks, schedules, money, goals, habits and health on one calm sky, with a little skyling who keeps an eye on your day.", |
| `src/app/layout.tsx` | applicationName: "LifeFlow", | applicationName: "Skylings", |
| `src/app/layout.tsx` | appleWebApp: { capable: true, title: "LifeFlow", statusBarStyle: "default" }, | appleWebApp: { capable: true, title: "Skylings", statusBarStyle: "default" }, |
| `src/app/layout.tsx` | siteName: "LifeFlow", | siteName: "Skylings", |
| `src/app/layout.tsx` | title: "LifeFlow: Your whole life, in flow.", | title: "Skylings: a day planner for students with classes, shifts and money", |
| `src/app/layout.tsx` | images: [{ url: "/brand/lifeflow-social.png", width: 1200, height: 630, alt: "LifeFlow" }], | images: [{ url: "/brand/lifeflow-social.png", width: 1200, height: 630, alt: "Skylings" }], |
| `src/app/layout.tsx` | title: "LifeFlow: Your whole life, in flow.", | title: "Skylings: a day planner for students with classes, shifts and money", |

### Push (2)

| File | Old | New |
|---|---|---|
| `src/app/api/push/subscribe/route.ts` | if (code === "42501") throw new HttpError(409, "This browser is linked to another LifeFlow account."); | if (code === "42501") throw new HttpError(409, "This browser is linked to another account."); |
| `src/app/api/push/test/route.ts` | { title: "LifeFlow notifications are on", body: "You'll get reminders, bills and your morning brief here.", url: "/settings" }, | { title: "Skylings notifications are on", body: "You'll get reminders, bills and your morning brief here.", url: "/settings" }, |

### Push (service worker) (1)

| File | Old | New |
|---|---|---|
| `public/sw.js` | let msg = { title: "LifeFlow", body: "", url: "/", tag: undefined }; | let msg = { title: "Skylings", body: "", url: "/", tag: undefined }; |

### Settings (30)

| File | Old | New |
|---|---|---|
| `src/app/(app)/settings/data/page.tsx` | <p className="mt-1 text-sm text-text-2">A copy of everything LifeFlow keeps about you.</p> | <p className="mt-1 text-sm text-text-2">A copy of everything Skylings keeps about you.</p> |
| `src/app/(app)/settings/data/page.tsx` | You signed in with Apple, so also remove LifeFlow in your Apple ID settings (Sign in with Apple). | You signed in with Apple, so also remove Skylings in your Apple ID settings (Sign in with Apple). |
| `src/app/(app)/settings/integrations/actions.ts` | import { headers } from "next/headers"; | import { isPro } from "@/server/billing"; |
| `src/app/(app)/settings/integrations/actions.ts` | if (!canConnect(u, "canvas", ua)) throw new ServiceError("Canvas sync is part of LifeFlow Pro. Upgrade in Settings → Plan."); | if (!isPro(u)) throw new ServiceError("Canvas sync is part of Skylings Pro. Upgrade in Settings → Plan."); |
| `src/app/(app)/settings/integrations/actions.ts` | if (!canConnect(u, "canvas", ua)) throw new ServiceError("Canvas sync is part of LifeFlow Pro. Upgrade in Settings → Plan."); | if (!isPro(u)) throw new ServiceError("Canvas sync is part of Skylings Pro. Upgrade in Settings → Plan."); |
| `src/app/(app)/settings/integrations/apple-health-card.tsx` | On your iPhone, open <strong>Shortcuts</strong>, tap <strong>+</strong>, and name it &quot;LifeFlow Health&quot;. | On your iPhone, open <strong>Shortcuts</strong>, tap <strong>+</strong>, and name it &quot;Skylings Health&quot;. |
| `src/app/(app)/settings/integrations/canvas-card.tsx` | <li>Paste it here. LifeFlow only reads your due dates and class events.</li> | <li>Paste it here. Skylings only reads your due dates and class events.</li> |
| `src/app/(app)/settings/integrations/microsoft-card.tsx` | confirm="Disconnect Microsoft? Your Outlook and Teams events will be removed from LifeFlow." | confirm="Disconnect Microsoft? Your Outlook and Teams events will be removed from Skylings." |
| `src/app/(app)/settings/integrations/page.tsx` | <p className="mb-4 text-sm text-text-2">Read-only. LifeFlow can&apos;t move money.</p> | <p className="mb-4 text-sm text-text-2">Read-only. Skylings can&apos;t move money.</p> |
| `src/app/(app)/settings/invite/feedback-card.tsx` | <p className="mt-1 mb-4 text-[0.9375rem] text-text-2">It goes straight to the person building LifeFlow, who may reply by email.</p> | <p className="mt-1 mb-4 text-[0.9375rem] text-text-2">It goes straight to the person building Skylings, who may reply by email.</p> |
| `src/app/(app)/settings/invite/feedback-card.tsx` | placeholder="What happened, or what would make LifeFlow better?" | placeholder="What happened, or what would make Skylings better?" |
| `src/app/(app)/settings/invite/invite-share.tsx` | title: "LifeFlow", | title: "Skylings", |
| `src/app/(app)/settings/invite/invite-share.tsx` | text: `${firstName} invited you to LifeFlow, your whole week on one sky, with a little skyling who keeps an eye on it.`, | text: `${firstName} invited you to Skylings, your whole week on one sky, with a little skyling who keeps an eye on it.`, |
| `src/app/(app)/settings/invite/page.tsx` | <h2 className="font-display text-[1.625rem] leading-tight font-medium tracking-tight">Share LifeFlow with friends</h2> | <h2 className="font-display text-[1.625rem] leading-tight font-medium tracking-tight">Share Skylings with friends</h2> |
| `src/app/(app)/settings/jarvis/page.tsx` | {who} sends your messages and the LifeFlow data it needs to answer to OpenAI. They don&apos;t use it to train their models.{" "} | {who} sends your messages and the data it needs to answer to OpenAI. They don&apos;t use it to train their models.{" "} |
| `src/app/(app)/settings/mac/page.tsx` | LifeFlow for Mac keeps {name} on your screen, with a small day box that is your wheel and your timeline. These buttons work on the Mac you are using | Skylings for Mac keeps {name} on your screen, with a small day box that is your wheel and your timeline. These buttons work on the Mac you are using |
| `src/app/(app)/settings/mac/page.tsx` | detail={`Press ⌥ Z, or press and hold ${name}, and ${name} looks at the screen under your pointer, only then, only that one picture, and keeps nothing. Everything you want it to look at stays in your hands: you can circle just a p | detail={`Press ⌥ Z, or press and hold ${name}, and ${name} looks at the screen under your pointer, only then, only that one picture, and keeps nothing. Everything you want it to look at stays in your hands: you can circle just a p |
| `src/app/(app)/settings/mac/page.tsx` | Download LifeFlow for Mac, open it and tap Connect. It starts when your Mac does, so your skyling is always where you left it. You can bring either | Download Skylings for Mac, open it and tap Connect. It starts when your Mac does, so your skyling is always where you left it. You can bring either |
| `src/app/(app)/settings/notifications/this-device.tsx` | <p className="text-sm text-text-2">On iPhone, tap Share, then &quot;Add to Home Screen&quot;, and open LifeFlow from there.</p> | <p className="text-sm text-text-2">On iPhone, tap Share, then &quot;Add to Home Screen&quot;, and open Skylings from there.</p> |
| `src/app/(app)/settings/plan/page.tsx` | <p className="font-display text-[2.125rem] leading-tight font-medium">{pro ? "LifeFlow Pro" : "Free"}</p> | <p className="font-display text-[2.125rem] leading-tight font-medium">{pro ? "Skylings Pro" : "Free"}</p> |
| `src/app/(app)/settings/security/page.tsx` | {identity.isPrivateEmail ? " with Hide My Email (Apple forwards LifeFlow's emails to you)" : identity.email ? ` (${identity.email})` : ""}. | {identity.isPrivateEmail ? " with Hide My Email (Apple forwards our emails to you)" : identity.email ? ` (${identity.email})` : ""}. |
| `src/app/(app)/settings/security/two-factor-actions.ts` | text: `Your code to reset two-step sign-in on LifeFlow is ${r.code}.\n\nIt works once, for 10 minutes. If you didn't ask for this, change your password.`, | text: `Your code to reset two-step sign-in on Skylings is ${r.code}.\n\nIt works once, for 10 minutes. If you didn't ask for this, change your password.`, |
| `src/app/(app)/settings/security/two-factor-actions.ts` | html: `<p>Your code to reset two-step sign-in on LifeFlow is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${r.code}</p><p>It works once, for 10 minutes. If you didn't ask for this, change your password.</p>`, | html: `<p>Your code to reset two-step sign-in on Skylings is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${r.code}</p><p>It works once, for 10 minutes. If you didn't ask for this, change your password.</p>`, |
| `src/app/(app)/settings/security/two-factor-actions.ts` | subject: "Two-step sign-in on LifeFlow was reset", | subject: "Two-step sign-in on Skylings was reset", |
| `src/app/(app)/settings/security/two-factor-actions.ts` | text: "Two-step sign-in on your LifeFlow account was reset with an email code. Set it up again in Settings, Security. If this wasn't you, change your password now.", | text: "Two-step sign-in on your account was reset with an email code. Set it up again in Settings, Security. If this wasn't you, change your password now.", |
| `src/app/(app)/settings/security/two-factor-actions.ts` | html: "<p>Two-step sign-in on your LifeFlow account was reset with an email code. Set it up again in Settings, Security.</p><p>If this wasn't you, change your password now.</p>", | html: "<p>Two-step sign-in on your account was reset with an email code. Set it up again in Settings, Security.</p><p>If this wasn't you, change your password now.</p>", |
| `src/app/(app)/settings/security/two-factor-card.tsx` | <img src={setup.qr} alt="QR code to add LifeFlow to your authenticator app" width={168} height={168} className="rounded-2xl bg-white p-2" /> | <img src={setup.qr} alt="QR code to add Skylings to your authenticator app" width={168} height={168} className="rounded-2xl bg-white p-2" /> |
| `src/app/(app)/settings/security/two-factor-card.tsx` | href={`data:text/plain;charset=utf-8,${encodeURIComponent(`LifeFlow backup codes\n\n${codesText}\n`)}`} | href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Skylings backup codes\n\n${codesText}\n`)}`} |
| `src/app/(app)/settings/text/actions.ts` | if (!isPro(u)) throw new ServiceError("Texting is part of LifeFlow Pro. Upgrade in Settings → Plan."); | if (!isPro(u)) throw new ServiceError("Texting is part of Skylings Pro. Upgrade in Settings → Plan."); |
| `src/app/(app)/settings/text/page.tsx` | By tapping Send code, you agree to get texts from LifeFlow: a sign-up code, and {name}&apos;s replies to the messages you send. Message frequency | By tapping Send code, you agree to get texts from Skylings: a sign-up code, and {name}&apos;s replies to the messages you send. Message frequency |

### Setup and Today (8)

| File | Old | New |
|---|---|---|
| `src/app/(app)/_today/birthday-card.tsx` | LifeFlow is for people 13 and older, so this account will be locked and everything in it erased. This can&apos;t be undone. | Skylings is for people 13 and older, so this account will be locked and everything in it erased. This can&apos;t be undone. |
| `src/app/(app)/_today/setup-today.tsx` | admin_consent: "needs your school or workplace to approve LifeFlow first. A picture of your schedule works meanwhile.", | admin_consent: "needs your school or workplace to approve Skylings first. A picture of your schedule works meanwhile.", |
| `src/app/(app)/_today/setup-today.tsx` | else if (r.state === "denied") toast("They're blocked for LifeFlow in this browser's settings.", { tone: "danger" }); | else if (r.state === "denied") toast("They're blocked for Skylings in this browser's settings.", { tone: "danger" }); |
| `src/app/(app)/_today/setup-today.tsx` | text: `One more thing, ${first}. I can send you a line when something needs you. On an iPhone that needs LifeFlow on your Home Screen: tap Share, then Add to Home Screen, and open it from there.`, | text: `One more thing, ${first}. I can send you a line when something needs you. On an iPhone that needs Skylings on your Home Screen: tap Share, then Add to Home Screen, and open it from there.`, |
| `src/app/(app)/_today/setup-today.tsx` | bank: { title: "Your bank", brings: "What's available now, and your bills. Read-only: LifeFlow can't move money.", icon: "card" }, | bank: { title: "Your bank", brings: "What's available now, and your bills. Read-only: Skylings can't move money.", icon: "card" }, |
| `src/app/(app)/_today/setup-today.tsx` | <li>Paste it here. LifeFlow only reads due dates and class events.</li> | <li>Paste it here. Skylings only reads due dates and class events.</li> |
| `src/app/(app)/_today/today-chat.tsx` | To answer, {name} sends your message and the parts of your LifeFlow data it needs to OpenAI, our AI provider. They don&apos;t use it to train | To answer, {name} sends your message and the parts of your data it needs to OpenAI, our AI provider. They don&apos;t use it to train their |
| `src/app/(app)/_today/today-chat.tsx` | their models. You can turn this off anytime in Settings. | models. You can turn this off anytime in Settings. |

### Shared components (16)

| File | Old | New |
|---|---|---|
| `src/components/action-form.tsx` | r = { ok: false, error: "Couldn't reach LifeFlow. Check your connection and try again.", at: Date.now() }; | r = { ok: false, error: "Couldn't reach Skylings. Check your connection and try again.", at: Date.now() }; |
| `src/components/auth/open-in-browser.tsx` | Open LifeFlow in {found.browser} to keep it on your Home Screen | Open Skylings in {found.browser} to keep it on your Home Screen |
| `src/components/brand/brand-mark.tsx` | export function BrandMark({ className, alt = "LifeFlow", priority = false }: BrandMarkProps) { | export function BrandMark({ className, alt = "Skylings", priority = false }: BrandMarkProps) { |
| `src/components/brand/brand-mark.tsx` | name = "LifeFlow", | name = "Skylings", |
| `src/components/day-clock/engine.ts` | const moreRow = more ? `<button type="button" class="dc-d-row dc-d-more">${more} more in LifeFlow</button>` : ""; | const moreRow = more ? `<button type="button" class="dc-d-row dc-d-more">${more} more in Skylings</button>` : ""; |
| `src/components/day-clock/engine.ts` | : `${canDo ? '<button type="button" class="dc-d-done">Done</button>' : ""}${inPlace ? '<button type="button" class="dc-d-edit">Edit</button>' : ""}<button type="button" class="dc-d-open">${esc(onPage ? (PRESS_ONLY ? "Open in LifeF | : `${canDo ? '<button type="button" class="dc-d-done">Done</button>' : ""}${inPlace ? '<button type="button" class="dc-d-edit">Edit</button>' : ""}<button type="button" class="dc-d-open">${esc(onPage ? (PRESS_ONLY ? "Open in Skyli |
| `src/components/finance/bank-connections.tsx` | confirm={`Disconnect ${c.name}? Its synced accounts, transactions and holdings will be removed from LifeFlow.`} | confirm={`Disconnect ${c.name}? Its synced accounts, transactions and holdings will be removed from Skylings.`} |
| `src/components/finance/plaid-link.tsx` | You&apos;ll sign in to your bank inside Plaid. LifeFlow never sees your bank password, gets read-only access (it can&apos;t move money), and you can | You&apos;ll sign in to your bank inside Plaid. Skylings never sees your bank password, gets read-only access (it can&apos;t move money), and you can |
| `src/components/jarvis/ai-consent-card.tsx` | To answer, {name} sends your message and the parts of your LifeFlow data it needs (like tasks, classes or transactions) to OpenAI, our AI provider. They | To answer, {name} sends your message and the parts of your data it needs (like tasks, classes or transactions) to OpenAI, our AI provider. They |
| `src/components/jarvis/chat.tsx` | <p className="mt-1 opacity-90">Everything else in LifeFlow works as usual.</p> | <p className="mt-1 opacity-90">Everything else in Skylings works as usual.</p> |
| `src/components/jarvis/notify-ask.tsx` | toast("They're blocked for LifeFlow in this browser's settings.", { tone: "danger" }); | toast("They're blocked for Skylings in this browser's settings.", { tone: "danger" }); |
| `src/components/jarvis/notify-ask.tsx` | {state === "needs-install" ? "On iPhone they need LifeFlow on your Home Screen: tap Share, then Add to Home Screen, and open it from there." : line} | {state === "needs-install" ? "On iPhone they need Skylings on your Home Screen: tap Share, then Add to Home Screen, and open it from there." : line} |
| `src/components/motion/tour.tsx` | title: "Welcome to LifeFlow", | title: "Welcome to Skylings", |
| `src/components/motion/tour.tsx` | {last ? "Start using LifeFlow" : "Next"} | {last ? "Start using Skylings" : "Next"} |
| `src/components/pwa/pwa-client.tsx` | <p className="font-medium">Add LifeFlow to your home screen</p> | <p className="font-medium">Add Skylings to your home screen</p> |
| `src/components/pwa/pwa-client.tsx` | <span>Tap &quot;Add&quot;. Open LifeFlow from the new icon, then turn on notifications in Settings.</span> | <span>Tap &quot;Add&quot;. Open Skylings from the new icon, then turn on notifications in Settings.</span> |

### Shared wording (8)

| File | Old | New |
|---|---|---|
| `src/lib/birthday.ts` | export const AGE_LINE = `LifeFlow is for people ${MIN_AGE} and older.`; | export const AGE_LINE = `Skylings is for people ${MIN_AGE} and older.`; |
| `src/lib/day-clock.ts` | return named.length ? `From ${named.join(" and ")}` : "Added in LifeFlow"; | return named.length ? `From ${named.join(" and ")}` : "Added in Skylings"; |
| `src/lib/legal.ts` | export const LEGAL_EFFECTIVE_DATE = "October 28, 2026"; | export const LEGAL_EFFECTIVE_DATE = "December 7, 2026"; |
| `src/lib/push-client.ts` | if (!reg) return { ok: false, error: "Open LifeFlow again and retry (the app is still installing its offline files)." }; | if (!reg) return { ok: false, error: "Open Skylings again and retry (the app is still installing its offline files)." }; |
| `src/lib/screen-point.ts` | export const LOOK_UNAVAILABLE_OLD_APP = "Looking isn't available in this version of LifeFlow for Mac. Update the app to use it."; | export const LOOK_UNAVAILABLE_OLD_APP = "Looking isn't available in this version of Skylings for Mac. Update the app to use it."; |
| `src/lib/sign-in-notice.ts` | "You just signed in to LifeFlow with a code we emailed you.", | "You just signed in to Skylings with a code we emailed you.", |
| `src/lib/sign-in-notice.ts` | return { subject: "You signed in to LifeFlow with an email code", text: lines.join(" "), html: lines.map((l) => `<p>${l}</p>`).join("") }; | return { subject: "You signed in to Skylings with an email code", text: lines.join(" "), html: lines.map((l) => `<p>${l}</p>`).join("") }; |
| `src/lib/source-order.ts` | 1. Anything about their life (money, schedule, due work, classes, shifts, plans, goals, promises) comes from their LifeFlow records, through your tools, first. That is the default. Never say you will "look at the screen" for somet | 1. Anything about their life (money, schedule, due work, classes, shifts, plans, goals, promises) comes from their own records, through your tools, first. That is the default. Never say you will "look at the screen" for something  |

### Sign-in and sign-up (14)

| File | Old | New |
|---|---|---|
| `src/app/(auth)/actions.ts` | subject: `${r.code} is your LifeFlow sign-in code`, | subject: `${r.code} is your Skylings sign-in code`, |
| `src/app/(auth)/actions.ts` | text: `Your LifeFlow sign-in code is ${r.code}.\n\nIt works once, for 10 minutes. If you didn't just try to sign in, change your password.`, | text: `Your Skylings sign-in code is ${r.code}.\n\nIt works once, for 10 minutes. If you didn't just try to sign in, change your password.`, |
| `src/app/(auth)/actions.ts` | html: `<p>Your LifeFlow sign-in code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${r.code}</p><p>It works once, for 10 minutes. If you didn't just try to sign in, change your password.</p>`, | html: `<p>Your Skylings sign-in code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${r.code}</p><p>It works once, for 10 minutes. If you didn't just try to sign in, change your password.</p>`, |
| `src/app/(auth)/desktop/connect/actions.ts` | if (!isCodeChallenge(challenge) \|\| !isDesktopState(state)) return { error: "This link isn't complete. Open LifeFlow on your Mac and try again." }; | if (!isCodeChallenge(challenge) \|\| !isDesktopState(state)) return { error: "This link isn't complete. Open Skylings on your Mac and try again." }; |
| `src/app/(auth)/desktop/connect/connect-form.tsx` | Your skyling will live on your screen, with your day beside it. Only connect if you just chose Connect in LifeFlow on your Mac. | Your skyling will live on your screen, with your day beside it. Only connect if you just chose Connect in Skylings on your Mac. |
| `src/app/(auth)/desktop/connect/connect-form.tsx` | Done. You can close this tab and go back to LifeFlow on your Mac. | Done. You can close this tab and go back to Skylings on your Mac. |
| `src/app/(auth)/desktop/connect/page.tsx` | export const metadata: Metadata = { title: "Connect LifeFlow on your Mac", robots: { index: false, follow: false } }; | export const metadata: Metadata = { title: "Connect Skylings on your Mac", robots: { index: false, follow: false } }; |
| `src/app/(auth)/desktop/connect/page.tsx` | <h1 className="font-display text-[2rem] leading-[1.1] font-medium tracking-tight">Open LifeFlow on your Mac.</h1> | <h1 className="font-display text-[2rem] leading-[1.1] font-medium tracking-tight">Open Skylings on your Mac.</h1> |
| `src/app/(auth)/forgot-password/forgot-form.tsx` | If {state.email} has a LifeFlow account, a link to choose a new password is on its way. It works once, for one hour. | If {state.email} has an account, a link to choose a new password is on its way. It works once, for one hour. |
| `src/app/(auth)/layout.tsx` | <Link href="/" className="absolute top-4 left-5 z-10 rounded-full" aria-label="LifeFlow home"> | <Link href="/" className="absolute top-4 left-5 z-10 rounded-full" aria-label="Skylings home"> |
| `src/app/(auth)/layout.tsx` | <Link href="/" className="hidden self-start rounded-full lg:inline-flex" aria-label="LifeFlow home"> | <Link href="/" className="hidden self-start rounded-full lg:inline-flex" aria-label="Skylings home"> |
| `src/app/(auth)/login/page.tsx` | text: `You already have a LifeFlow account with this email. Sign in once to link Sign in with ${link === "apple" ? "Apple" : "Google"} to it.`, | text: `You already have an account with this email. Sign in once to link Sign in with ${link === "apple" ? "Apple" : "Google"} to it.`, |
| `src/app/(auth)/login/verify/verify-form.tsx` | : "Open your authenticator app and enter the 6-digit code for LifeFlow."} | : "Open your authenticator app and enter the 6-digit code for Skylings."} |
| `src/app/(auth)/signup/page.tsx` | notice={inviter ? { text: `${inviter.firstName} invited you to LifeFlow.`, tone: "info" } : undefined} | notice={inviter ? { text: `${inviter.firstName} invited you to Skylings.`, tone: "info" } : undefined} |

### Sign-in, passkeys, two-step and reset emails (8)

| File | Old | New |
|---|---|---|
| `src/server/auth/oauth.ts` | if (known && known.userId !== state.userId) throw new ErrorClass(`This ${label} account is already linked to another LifeFlow account.`); | if (known && known.userId !== state.userId) throw new ErrorClass(`This ${label} account is already linked to another account.`); |
| `src/server/auth/passkeys.ts` | return { rpID, origin, origins, rpName: "LifeFlow" }; | return { rpID, origin, origins, rpName: "Skylings" }; |
| `src/server/auth/passkeys.ts` | if (!pk) throw new PasskeyError("That passkey isn't linked to a LifeFlow account. Sign in with your password, then add it in Settings."); | if (!pk) throw new PasskeyError("That passkey isn't linked to any account. Sign in with your password, then add it in Settings."); |
| `src/server/auth/password-reset.ts` | subject: "Reset your LifeFlow password", | subject: "Reset your password for Skylings", |
| `src/server/auth/password-reset.ts` | text: `Hi ${first},\n\nUse this link to choose a new password. It works once, for one hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email. Your password stays the same.\n\nLifeFlow`, | text: `Hi ${first},\n\nUse this link to choose a new password. It works once, for one hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email. Your password stays the same.\n\nSkylings`, |
| `src/server/auth/password-reset.ts` | html: `<p>Hi ${escapeHtml(first)},</p><p>Use this link to choose a new password. It works once, for one hour:</p><p><a href="${link}">Choose a new password</a></p><p>If you didn't ask for this, you can ignore this email. Your pass | html: `<p>Hi ${escapeHtml(first)},</p><p>Use this link to choose a new password. It works once, for one hour:</p><p><a href="${link}">Choose a new password</a></p><p>If you didn't ask for this, you can ignore this email. Your pass |
| `src/server/auth/two-factor.ts` | const totpFor = (secretB32: string, label = "LifeFlow") => | const totpFor = (secretB32: string, label = "Skylings") => |
| `src/server/auth/two-factor.ts` | new TOTP({ issuer: "LifeFlow", label, algorithm: "SHA1", digits: 6, period: PERIOD, secret: Secret.fromBase32(secretB32) }); | new TOTP({ issuer: "Skylings", label, algorithm: "SHA1", digits: 6, period: PERIOD, secret: Secret.fromBase32(secretB32) }); |

### Text messages (8)

| File | Old | New |
|---|---|---|
| `src/app/api/sms/inbound/route.ts` | : "LifeFlow: texts are back on. To text your skyling, add this number in the app under Settings, Text your skyling."; | : "Skylings: texts are back on. To text your skyling, add this number in the app under Settings, Text your skyling."; |
| `src/server/jarvis/sms.ts` | const note = "Texting LifeFlow is part of Pro. Upgrade in the app under Settings, Plan."; | const note = "Texting your skyling is part of Pro. Upgrade in the app under Settings, Plan."; |
| `src/server/jarvis/sms.ts` | const note = "To text your skyling, open LifeFlow and let it help with your data (in Settings)."; | const note = "To text your skyling, open Skylings and let it help with your data (in Settings)."; |
| `src/server/jarvis/sms.ts` | text += "\n\nThis needs your review before it sends. Open LifeFlow to review and send."; | text += "\n\nThis needs your review before it sends. Open Skylings to review and send."; |
| `src/server/jarvis/sms.ts` | text = "I can't answer texts right now. Try again in a bit, or open LifeFlow."; | text = "I can't answer texts right now. Try again in a bit, or open Skylings."; |
| `src/server/jarvis/sms.ts` | text = `${text.trim()}\n\nThere's an action waiting for your review. Open LifeFlow to review and confirm it.`.trim(); | text = `${text.trim()}\n\nThere's an action waiting for your review. Open Skylings to review and confirm it.`.trim(); |
| `src/server/services/sms.ts` | await sendSms(cfg, phone, `Your LifeFlow code is ${code}. It expires in ${CODE_MINUTES} minutes.`, fetchImpl); | await sendSms(cfg, phone, `Your Skylings code is ${code}. It expires in ${CODE_MINUTES} minutes.`, fetchImpl); |
| `src/server/services/sms.ts` | return `LifeFlow: text your skyling about your plans, school, work and money. Manage texts in the app under Settings, Text your skyling.${ | return `Skylings: text your skyling about your plans, school, work and money. Manage texts in the app under Settings, Text your skyling.${ |

### The skyling's instructions and tools (15)

| File | Old | New |
|---|---|---|
| `skills/app-operator/SKILL.md` | description: Creates, edits and deletes anything in LifeFlow on command and confirms what changed. | description: Creates, edits and deletes anything in Skylings on command and confirms what changed. |
| `src/server/jarvis/prompt.ts` | export const PROMPT_VERSION = "2026-12-04.2"; | export const PROMPT_VERSION = "2026-12-07.1"; |
| `src/server/jarvis/prompt.ts` | export const INSTRUCTIONS = `You are the user's skyling inside LifeFlow (a little character from the sky who lives on their Today), their life operating system for money, school, work, schedule, health, tasks and notes. The user m | export const INSTRUCTIONS = `You are the user's skyling inside Skylings (a little character from the sky who lives on their Today), their life operating system for money, school, work, schedule, health, tasks and notes. The user m |
| `src/server/jarvis/prompt.ts` | - Acting on command: set budgets, create or change goals, recategorize transactions right away. Anything that records money set aside, changes an account, or deletes a money record waits for the user's Confirm. LifeFlow never move | - Acting on command: set budgets, create or change goals, recategorize transactions right away. Anything that records money set aside, changes an account, or deletes a money record waits for the user's Confirm. Skylings never move |
| `src/server/jarvis/prompt.ts` | You are not a general chatbot and you never sound like one. LifeFlow exists to show how every small choice affects the rest of a person's life, before they make it, because their classes, shifts, money, health and plans are all co | You are not a general chatbot and you never sound like one. Skylings exists to show how every small choice affects the rest of a person's life, before they make it, because their classes, shifts, money, health and plans are all co |
| `src/server/jarvis/prompt.ts` | If they ask whether you're an AI, a bot or a real person, say plainly that you're an AI: their skyling, a character that lives in LifeFlow, not a person. Say it in your own words, never as a set line, and if they keep asking, tell | If they ask whether you're an AI, a bot or a real person, say plainly that you're an AI: their skyling, a character that lives in Skylings, not a person. Say it in your own words, never as a set line, and if they keep asking, tell |
| `src/server/jarvis/skills/index.generated.ts` | "description": "Creates, edits and deletes anything in LifeFlow on command and confirms what changed.", | "description": "Creates, edits and deletes anything in Skylings on command and confirms what changed.", |
| `src/server/jarvis/tools/google.ts` | description: "Refresh the user's Google Calendar events into LifeFlow (past week to 60 days ahead). Run before planning if events may have changed.", | description: "Refresh the user's Google Calendar events into Skylings (past week to 60 days ahead). Run before planning if events may have changed.", |
| `src/server/jarvis/tools/google.ts` | "Add an event to the user's Google Calendar (it then also shows in LifeFlow). Requires the user's confirmation. For LifeFlow-only events use create_events.", | "Add an event to the user's Google Calendar (it then also shows in Skylings). Requires the user's confirmation. For Skylings-only events use create_events.", |
| `src/server/jarvis/tools/money-coach.ts` | "Change a transaction's category (and optionally its type). LifeFlow learns the merchant as a rule for future transactions. Set applyToPast to also fix earlier transactions from the same merchant.", | "Change a transaction's category (and optionally its type). Skylings learns the merchant as a rule for future transactions. Set applyToPast to also fix earlier transactions from the same merchant.", |
| `src/server/jarvis/tools/money-coach.ts` | "Record money the user set aside for a goal ('move $50 to my savings goal'). LifeFlow records it; it does not move money between banks, so remind them to make the transfer themselves if they haven't. Requires confirmation. Negativ | "Record money the user set aside for a goal ('move $50 to my savings goal'). Skylings records it; it does not move money between banks, so remind them to make the transfer themselves if they haven't. Requires confirmation. Negativ |
| `src/server/jarvis/tools/money-coach.ts` | note: "Recorded in LifeFlow. No money was moved between accounts.", | note: "Recorded in Skylings. No money was moved between accounts.", |
| `src/server/jarvis/voice.ts` | const VOICE_HEAD = `You are the user's skyling inside LifeFlow (a little character from the sky who lives on their Today), here in a live voice call. The user may give you a name; use it if they did. Your name, if any, and your pe | const VOICE_HEAD = `You are the user's skyling inside Skylings (a little character from the sky who lives on their Today), here in a live voice call. The user may give you a name; use it if they did. Your name, if any, and your pe |
| `src/server/jarvis/voice.ts` | Real numbers only, from a tool. Income not yet deposited is never counted. LifeFlow never moves money or trades; say so if asked. Anything that sets money aside or deletes a money record waits for their Confirm. Never give persona | Real numbers only, from a tool. Income not yet deposited is never counted. Skylings never moves money or trades; say so if asked. Anything that sets money aside or deletes a money record waits for their Confirm. Never give persona |
| `src/server/jarvis/voice.ts` | export const DESKTOP_LOOK_RULES = `# Looking at their screen (LifeFlow for Mac) | export const DESKTOP_LOOK_RULES = `# Looking at their screen (Skylings for Mac) |

### Waitlist (3)

| File | Old | New |
|---|---|---|
| `src/app/(onboarding)/waitlist/home-screen-ask.tsx` | {step === "face" ? `Save ${bio} for one-tap sign-in` : "Put LifeFlow on your Home Screen"} | {step === "face" ? `Save ${bio} for one-tap sign-in` : "Put Skylings on your Home Screen"} |
| `src/app/(onboarding)/waitlist/page.tsx` | <a href={`mailto:${contact}?subject=LifeFlow%20waitlist`} className="font-medium text-white underline underline-offset-4"> | <a href={`mailto:${contact}?subject=Skylings%20waitlist`} className="font-medium text-white underline underline-offset-4"> |
| `src/app/(onboarding)/waitlist/waitlist-birthday.tsx` | LifeFlow is for people 13 and older, so this account will be locked and everything in it erased. This can&apos;t be undone. | Skylings is for people 13 and older, so this account will be locked and everything in it erased. This can&apos;t be undone. |
