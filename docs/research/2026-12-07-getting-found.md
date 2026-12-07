# How Skylings gets found

Read 2026-12-07. Market researcher, for the COO. Nothing here changes the product, the site or the listing.

## 1. Question

How do people and AI tools find Skylings, which parts can we change ourselves, and what should we do first at zero users?

## 2. Short answer

At zero users, the App Store page is the product's front door, and Apple says three things on it decide the tap: the icon and name, the subtitle, and the first one to three screenshots. The website matters for Google, Bing and AI answers, but it has no history, so move it to skylingsapp.com now, before it earns any. Google says AI answers use the normal search index and that you need no special AI file. So "AI optimisation" is mostly the same work as search: a crawlable, accurate site that says plainly what the app is. The cheapest big win is to publish robots.txt, a sitemap and honest page titles, verify Search Console and Bing Webmaster Tools, and set up App Store Connect analytics before launch day. Nothing here needs money. Paid keyword tools and Apple Ads are optional and the owner's call.

## 3. Findings by channel

For each: **change** (we control), **influence** (we shape, others decide), **watch** (we only read), **data** (what we can get and how), **top 3 moves**.

### SEO (Google, Bing, DuckDuckGo)

- **Today's state (verified live by the COO):** no robots.txt, sitemap, canonical tag, structured data, or visit counting. Title and description still say LifeFlow.
- **Change:** robots.txt, sitemap.xml, titles, descriptions, canonical tags, headings, page copy, internal links, redirects, speed, and the support and privacy pages.
- **Influence:** whether and when Google indexes and ranks pages. Links from other sites.
- **Watch:** rankings, other sites' links.
- **Which index:** Google uses its own. Bing uses its own and feeds Copilot (Bing's own docs, via search results). DuckDuckGo using Bing's results is repeated by SEO blogs, but I could not open DuckDuckGo's page (blocked here), so **not verified**. Plan as if Bing covers Bing, Copilot and probably DuckDuckGo.
- **Data (free):** Google Search Console (queries, clicks, indexed pages, and since 2026 a Generative AI performance report, below). Bing Webmaster Tools (free; added an AI Performance report in public preview in February 2026). IndexNow pings Bing when pages change (free). Visit counting: Vercel Web Analytics is on the platform we already use (price: not checked, so check the plan before turning it on). Never needed: paid rank trackers. Google's spam rules also ban automated rank-check queries ("machine-generated traffic").
- **Moving to the new domain (Google's own steps, read today):**
  1. Verify both old and new domains in Search Console first. Today neither is verified.
  2. Map every old URL to its new one (we have about five: /, /privacy, /terms, /support, plus the app's well-known file).
  3. Give each new page a self-pointing canonical tag, update internal links, and publish a new sitemap.
  4. Use permanent server redirects (301 or 308), each old URL straight to its matching new URL, not all to the home page.
  5. Turn on redirects, then use Search Console's Change of Address for the old domain, and submit the new sitemap.
  6. Keep the redirects at least one year, ideally forever. Expect rankings to wobble for weeks.
  7. Do not change anything else (design, copy, URLs) in the same week. Remove any leftover noindex or robots block.
  - Our extra: the iPhone app's universal-link file (`apple-app-site-association`) must answer on the new domain before the app ships (the store notes say it still redirects there). Keep lifeflowweb.com answering it too.
  - With no history, we lose almost nothing by moving now. Waiting is the costly choice.
- **Top 3:** (1) Move to skylingsapp.com with the steps above, and verify both domains in Search Console and Bing. (2) Ship robots.txt, sitemap.xml, canonical tags, and a title and description that say what the app is for ("Skylings: a day planner for students with classes, shifts and money"). (3) Add visit counting and UTM tags on every link we post.

### GEO (ChatGPT, Claude, Gemini, Grok, Perplexity)

- **How they come to name a product:** from training data (old, slow, we cannot touch it), and from live search at answer time (fast, and we can influence it). For live search, each tool has its own crawler.
  - **Google (Gemini, AI Overviews, AI Mode):** uses the normal Search index. Google's guide says it is SEO, you need no new files, and "Google Search itself doesn't use" llms.txt or AI text files. It lists chunking content, rewriting for AI, and fake brand mentions as unneeded. ([Google](https://developers.google.com/search/docs/appearance/ai-features), read today; the page shows no date.)
  - **Anthropic (Claude):** three bots. ClaudeBot (training), Claude-User (fetches a page when a person asks), Claude-SearchBot (search index). All honour robots.txt. ([Anthropic support](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler), read today.)
  - **OpenAI (ChatGPT):** GPTBot (training), OAI-SearchBot (ChatGPT search), ChatGPT-User (user-triggered fetch, and OpenAI's wording on robots.txt for it has changed). Only a search summary of OpenAI's docs page was read; the page itself was blocked here. **Not verified first-hand.** Whether ChatGPT search leans on Bing is **not verified**: OpenAI does not say so in what I found.
  - **Perplexity, Grok:** their docs were blocked or not found. **Not verified.** Assume robots.txt rules and that being in the normal web index helps.
- **llms.txt:** a proposed file. Google says it ignores it. For others, secondary studies (not primary) found it almost never fetched. One 12-week study counted GPTBot fetching it 7 times across 83 sites. **No provider has been shown to honour it.** It costs five minutes, so add one if we want, but expect nothing. ([Ahrefs](https://ahrefs.com/blog/what-is-llms-txt), [Search Engine Land](https://searchengineland.com/does-llms-txt-matter-467740), read via search only.)
- **Change:** let the search bots in (robots.txt), keep one clear fact page about what Skylings is, price, platforms, who made it. Keep wording identical across the site, the store listing and any profile. Whether to block training bots is a policy call for the owner.
- **Influence:** whether other pages mention us (Reddit, directories, reviews). AI answers often pull from such pages. How much, per tool: **not verified**.
- **Watch:** what each tool says about us.
- **Data / repeatable check (free):** a fixed list of 15 prompts ("best planner app for students who work", "app that puts class schedule and work shifts together", "what is Skylings") asked in each of the five tools every month, by an agent or by hand, answers pasted into a dated file, counting: named or not, described correctly or not, which sources shown. Search Console's Generative AI report shows Google's AI impressions (rolled out worldwide by 2026-08-31 per Google's help page, via search; no query data, and AI Mode is not split out). Bing's AI Performance report shows Copilot citations. Paid AI-tracking tools exist; not needed now.
- **Top 3:** (1) robots.txt that allows OAI-SearchBot, Claude-SearchBot, PerplexityBot and Googlebot. (2) One plain "What is Skylings" page with the facts, written once and reused everywhere. (3) Start the monthly 15-prompt check now, so launch has a baseline of "not named".

### AEO (direct answers, snippets, People also ask, voice)

- **Facts:** Google retired FAQ rich results: "The FAQ rich result feature is no longer shown in Google Search results" (June 15, 2026 entry, [Google](https://developers.google.com/search/docs/appearance/structured-data/faqpage), read today). So FAQ markup earns nothing visible. Structured data is not required for AI answers either. Software app markup needs a rating or review ([Google](https://developers.google.com/search/docs/appearance/structured-data/software-app), read today). We have no real rating yet, so adding one would be false. Skip it until the store has real ones.
- **What still works (general practice, not a Google promise):** a page whose heading is the question and whose first sentence is the answer, in under 40 words, followed by detail. Plain headings, short paragraphs, a visible date. Voice assistants read the same top result.
- **Change:** page shape and wording. **Influence:** whether a snippet or answer picks us. **Watch:** People also ask boxes.
- **Data:** Search Console queries filtered to questions ("how to", "what is", "can I").
- **Top 3:** (1) A page per real question students ask where we have first-hand answers ("How do I fit work shifts around exams?"), each answering in the first sentence. (2) Mark up only what is true: Organization and WebSite now; add MobileApplication when real ratings exist. (3) A short visible "last updated" date on every page.

### ASO (iPhone App Store, Mac App Store)

- **What a person sees, in order** (Apple, [product page](https://developer.apple.com/app-store/product-page/) and [search](https://developer.apple.com/app-store/search/), read today). In search results: name, subtitle, icon, developer, rating, and the first one to three screenshots (or the preview video if there is one). Apple also shows "app tags" made by language models from our metadata. Tap, then the product page: icon, name, subtitle, previews and screenshots, promotional text and the first sentence of the description (the rest hides behind "more"), in-app purchases, ratings and reviews, What's New.
- **What decides the tap:** icon, name, subtitle, rating, first screenshots. **What decides the download:** screenshots and preview, the rating, the first description sentence. (This ordering follows Apple's own list of what shows in results; Apple does not publish weights, so how much each counts is **not verified**.)
- **Ranking inputs (Apple):** text match on name, subtitle, keywords and category; downloads, ratings and reviews. The keywords field (100 characters) is hidden. Promotional text does not affect ranking. Do not repeat words across fields.
- **Change:** name, subtitle, keywords, description, promotional text, screenshots, preview video (up to 3, 30 seconds, screen captures of the app only), categories, What's New, up to 70 custom product pages, in-app events, the review prompt timing.
- **Influence:** ratings and reviews, downloads, and whether Apple features us.
- **Watch:** competitor listings, our rank for a keyword.
- **Custom product pages:** can now carry keywords so they show for those searches instead of the default page, each with its own link for ads, posts and emails, and each measured in App Analytics. Good fit: one page for "student", one for "shift workers". ([Apple](https://developer.apple.com/app-store/custom-product-pages/), read today.)
- **Product Page Optimization:** Apple tests alternate icons, screenshots and previews on random visitors. It needs traffic. Not useful until there are real visitors.
- **Ratings prompt:** the system prompt appears at most 3 times in 365 days, and Apple forbids rewards for ratings and "are you enjoying it?" filters that route unhappy people away. I could not read the page text, so this is from Apple's well-known rule and the page summary. Verify before building. Ask after a real win (a star claimed, a clash fixed), never at launch or in setup.
- **Data (free):** App Store Connect Analytics: impressions, product page views, downloads, conversion (downloads divided by unique impressions), source (App Store search, browse, referral), retention, and per custom page. Apple Ads keyword popularity: Apple's own pages show a 1 to 5 scale; our store notes say 5 to 100 and that it is free without running a campaign. I found no Apple page confirming either, and one analysis says Apple changed the data in late 2025. **Not verified.** The owner should check it in his account before relying on it. Paid tools exist (the one I saw: about $20 per 1,000 keyword checks); not needed.
- **Where I'd change `docs/store/app-store.md`:**
  1. Keep AI out of the name (agree). Apple adds LLM-made tags from metadata, so a clear description does some of that job.
  2. Name A, "Skylings: Student Planner" fits Apple's rule 2.3.7 (accurate keywords, no other apps' names, no prices). Keep.
  3. Add two screenshots decisions: caption the first three with one benefit each, because they show in search; and include a dark mode shot (Apple recommends one if supported).
  4. Add a preview video: it takes the place of screenshots in search results, so the first seconds matter. Only a real screen recording (rule 2.3.4).
  5. Plan two custom product pages from day one (students, work plus school) with their own keywords.
  6. Subtitle: the draft "Class schedule, shifts, budget" uses the word "budget", but the product rules say there is no budget page. Say "Class schedule, shifts, money" if the truth rules apply. Flagged for the store lead.
- **Mac App Store:** same listing and search rules apply (the store notes plan Mac later); I found no separate Mac ranking documentation. **Not verified.**
- **Top 3:** (1) Make the first three screenshots and the subtitle carry the one idea: classes, shifts and money on one sky. (2) Turn on App Store Connect analytics reading from the first TestFlight-to-live week and log it weekly. (3) Two custom product pages, one link each for the site and social posts.

### Wider channels (one paragraph each)

- **Spotlight and Siri (App Intents):** exposing actions like "Add a shift" or "What's next today" lets them appear in Spotlight and Shortcuts. The Apple page fetch failed; the general idea is documented but **not verified today**. Real work for the app builder (medium to large). Worth doing after launch, because it is search that lives on the phone.
- **Safari Smart App Banner and universal links:** one meta tag on the site (`apple-itunes-app` with the app id) puts a banner on iPhone Safari with a View or Open button. Easy, free, a builder's small change. The banner page text did not load, so detail is from general knowledge. Universal links already planned (the well-known file).
- **Product Hunt:** a one-day launch spike and a lasting link. Rules and best practice **not verified**. A person posts it under the owner's name, so it needs him. Not automatable honestly.
- **Software directories (AlternativeTo, SaaS lists, student tool lists):** free listings, slow and small, but they are the pages AI answers like to cite (cited-source claim **not verified**). An agent can draft, a person submits.
- **Reddit:** where students ask "what planner do you use". Many communities ban self-promotion and accounts that only promote get banned (sub rules vary; not verified per sub). Agents may read and summarise; any post under the owner's name is his.
- **TikTok and Instagram search:** people now search these like a search engine. Our existing short-video work covers it. What to add: say the keyword in the first line, in the caption and on screen ("student planner", "class schedule and work shifts"). Metricool gives the numbers.
- **YouTube:** the second biggest search surface; a screen-recorded "my week with Skylings" is findable for years. Video editing is human plus agent.
- **Worth watching:** AI answers that show paid placements. One source reports OpenAI documents an ads crawler, OAI-AdsBot, for ChatGPT ads (secondary, **not verified**). Also AI Mode in Google and Apple's app tags. Neither needs action yet.

## 4. Ranked proposals (at most 10)

| # | Move | Who | Effort | Should change | Measure |
|---|---|---|---|---|---|
| 1 | Move to skylingsapp.com with 301s, canonicals, new title and description, Search Console on both domains | Builder, then owner clicks verify | Small to medium | Keeps all future ranking on one name | Pages indexed on the new domain (Search Console) |
| 2 | robots.txt (allow search bots), sitemap.xml, llms.txt optional | Builder | Small | Pages get crawled at all | Search Console "indexed pages", Bing Webmaster Tools |
| 3 | Visit counting and UTM links everywhere | Builder, marketer | Small | We can see where visitors come from | Visits by source |
| 4 | Store listing: caption the first three screenshots, subtitle, keywords, promo text | App Store lead | Small | Search tap and download rate | App Store Connect conversion rate |
| 5 | App Store Connect analytics read weekly into a dated file | App Store lead | Small | We see the funnel from day one | Impressions, page views, downloads |
| 6 | Two custom product pages with keywords | App Store lead | Medium | Better match for "student" and "work plus school" searches | Per-page conversion |
| 7 | "What is Skylings" fact page plus 5 to 8 question pages from real student questions | Marketer, builder | Medium | Direct answers and AI citations | Search Console queries; monthly 15-prompt check |
| 8 | Monthly 15-prompt AI check in five tools | Marketer (agent) | Small | Baseline for how AI tools name us | Named, correct, sources (dated file) |
| 9 | Smart App Banner on the site after the app is live | Builder | Small | Site visitors become store visits | Referral source in App Analytics |
| 10 | Rating prompt after a real win, plus review replies | Builder, App Store lead | Small to medium | Rating, which shows in search and ranks | Rating count and average |

## 5. Things to avoid

- **Keyword stuffing, hidden text, cloaking, doorway pages, sneaky redirects, scaled thin pages made by AI:** all on Google's [spam policies](https://developers.google.com/search/docs/essentials/spam-policies) (read today). Do not mass-produce pages ("student planner for [every city]").
- **Redirecting every old page to the home page** or changing many things during the move ([Google site-move guide](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)).
- **Leaving a development noindex or robots block on** after the move (same).
- **Fake or paid reviews, rewards for ratings, filtering unhappy users away:** Apple's Section 3 says it may expel developers ([guidelines](https://developer.apple.com/app-store/review/guidelines/), read today).
- **Other apps' names, trademarks (Canvas, Notion), prices or untrue claims in name, subtitle or keywords** (rule 2.3.7). Screenshots must show the app in use (2.3.3). Previews are screen captures only (2.3.4). Metadata must match the app (2.3.1).
- **Features in the listing that are not live** (the Health and widget lines wait for the device check).
- **Fake structured data** such as invented star ratings.
- **Fake brand mentions or sock-puppet Reddit posts.** Google lists inauthentic mentions as not needed and it breaks our truth rules.
- **Rank-check scrapers** hitting Google (spam policy).
- **Our own rules:** "assistant", "companion", leading with "AI", em dashes in public copy, "calm place".

## 6. Journey numbers to collect

| Step | Number | Where it comes from |
|---|---|---|
| Discovery | Search impressions and clicks | Search Console; Bing Webmaster Tools |
| Discovery | Named in AI answers (yes or no, described right or not) | Monthly 15-prompt check; Search Console and Bing AI reports |
| Discovery | Social views | Metricool |
| Site visits | Visits by source | Visit counting (to add), UTM tags |
| Store page views | Impressions, page views, conversion by source and by custom page | App Store Connect Analytics |
| Downloads | First-time downloads | App Store Connect Analytics |
| Sign-ups | Accounts created and joined waitlist | Our own database (counts only) |
| Activation | Share who connect one real thing and see the proof line | Our first-run timing panel in Admin App |
| Retention | Day 1 and day 7 return | App Store Connect Analytics; our own sessions |

The hard gap: linking a site visit to a download. Apple's analytics shows referrals by website but not by person, and we should not track people. Use custom product page links per campaign instead.

## 7. Gaps

- **Not verified:** DuckDuckGo's index; OpenAI, Perplexity and Grok crawler pages (blocked here, only search summaries read); whether ChatGPT search uses Bing; the Apple Ads popularity scale; Smart Banner and ratings prompt page text; App Intents page; Product Hunt and Reddit rules; Mac-specific ranking; how much AI answers rely on Reddit or directories; Vercel analytics price.
- **How to close them:** an owner check of Apple Ads keyword tool; an agent session with those hosts allowed; the first monthly AI check; a survey question "how did you hear about Skylings?" on sign-up.

## 8. Sources (read 2026-12-07)

- [Google, move a site with URL changes](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
- [Google, AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)
- [Google, FAQ structured data (feature retired)](https://developers.google.com/search/docs/appearance/structured-data/faqpage)
- [Google, software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app)
- [Google, spam policies](https://developers.google.com/search/docs/essentials/spam-policies)
- [Anthropic, crawlers](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- [OpenAI crawler docs](https://developers.openai.com/api/docs/bots) (search summary only)
- [Ahrefs on llms.txt](https://ahrefs.com/blog/what-is-llms-txt), [Search Engine Land](https://searchengineland.com/does-llms-txt-matter-467740) (search summaries only)
- [Google Search Console Generative AI report help](https://support.google.com/webmasters/answer/16984139) and [Google blog, June 2026](https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports) (search summaries only)
- [Bing, AI Performance report, Feb 2026](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview) (search summary only)
- [Apple, product page](https://developer.apple.com/app-store/product-page/), [search](https://developer.apple.com/app-store/search/), [custom product pages](https://developer.apple.com/app-store/custom-product-pages/), [review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple, analytics help](https://developer.apple.com/help/app-store-connect-analytics/overview/analytics-dashboard/) (search summary only)
- [Apple Ads, popularity (search summary)](https://adapty.io/apple-ads/glossary/search-popularity/), [aso.dev on the late 2025 data change](https://aso.dev/blog/apple-ads-popularity-massive-drop/)
- Local: `docs/marketing/PLAYBOOK.md`, `docs/store/app-store.md`, `docs/marketing/skills/README.md`, `CLAUDE.md`

## What changed because of this report

The four skills now live in `.claude/skills/` (`store-listing`, `search-pages`, `ai-answers`, `direct-answers`). The avoid list is in each skill's "Never" section. The ten ranked moves wait for the COO's sequencing against TestFlight.
