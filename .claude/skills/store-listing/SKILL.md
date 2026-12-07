---
name: store-listing
description: >
  Write, check and improve the App Store listing for Skylings (name, subtitle, keywords, promotional text,
  description, screenshot captions, custom product pages). Use when the listing is drafted or changed, before
  each release, or when the store numbers say the page is not turning views into downloads.
user-invokable: true
argument-hint: "[what changed, or the numbers from App Store Connect]"
---

# Store listing (ASO)

**Who uses it:** the App Store lead (owner of `docs/store/app-store.md`). The marketer reads it for captions and links. The builder only supplies real screenshots.

## What a person sees (Apple's order)
In search: name, subtitle, icon, rating, the first one to three screenshots (or the preview video). On the page: previews and screenshots, promotional text, the first sentence of the description, ratings. Ranking uses name, subtitle, keywords, category, downloads and ratings. Promotional text does not rank.

## Steps
1. Read `docs/store/app-store.md` sections 1 and 5 and `docs/marketing/PLAYBOOK.md` sections 1 and 2. List what the app really does today. Cut any line that is not live.
2. **Name and subtitle** (30 characters each, counted by tool, not by eye). Current pick: `Skylings: Student Planner` and a subtitle of three searched words. Write only what is true today. Money has no Budget page, but monthly limits set by a sentence to the skyling are live, so check with the App Store lead whether 'budget' or 'money' is the truer word before changing the subtitle.
3. **Keywords** (100 characters, commas, no spaces). Never repeat a word from the name, subtitle or category. No plurals of words already used, no "app", no other apps' names.
4. **Promotional text** (170): one plain line on the benefit. Free to change any time. It does not help ranking.
5. **Description:** the first sentence must stand alone, because only it shows before "more". Then short lines, one idea each.
6. **Screenshots:** the first three carry the search tap. One benefit per frame, a short caption, the real app on the demo account, a dark mode frame. A preview video is a screen recording of the app only.
7. **Custom product pages:** plan one per audience (students, work plus school). Each gets its own keywords and its own link for posts and the site. Never reuse a keyword combination across two pages.
8. Check every line against Apple rule 2.3 (accurate metadata, screenshots show the app in use, no trademarks, no prices in metadata).
9. Write the result as a dated file under `docs/store/` or the report, with the old and new text side by side.

**Example.** Weak first sentence: "Skylings is the all-in-one app for everything." Better: "Skylings puts your classes, work shifts, due dates and money on one sky." Screenshot 1 caption: "Your whole week, one sky."

## House rules
- Follow the playbook's truth rules. Never "assistant" or "companion". Never lead with "AI" (whether "AI" appears in the store name is the owner's open decision; until he decides, keep it out of the name and subtitle).
- Real numbers only. No invented ratings, download counts or "#1".
- No em dashes in listing copy. No "calm place".
- Claim only what the app does today. Health and widget lines wait for the device check.
- Never state a trial, price or code until the owner sets it.

## Decide alone / report after / needs the owner
Alone means without the owner's yes, never without review: every change to the site, the app or the listing still goes through the COO's review gate (`docs/team.md`).
- **Alone, then report:** typo and wording fixes, keyword swaps within the rules, promotional text, caption wording, What's New text.
- **Needs the owner:** the store name, the price or trial, any paid test or Apple Ads, new screenshots' look, the first submission, replying to reviews in his name (draft only), anything outside our own listing and site.

## How to tell it worked
- **Conversion rate** (downloads divided by unique impressions) in App Store Connect, Analytics, by source. Read weekly. Judge after about 2 weeks and a few hundred impressions; with fewer, say "not enough yet".
- **Impressions from App Store search** for the same period: shows whether keyword changes moved reach.
- Change one thing at a time, and log the date.

## Never
- Stuff keywords, repeat words across fields, or name other apps or trademarks (rule 2.3.7).
- Show features that do not exist, or screenshots that are only a splash or login (2.3.3).
- Ask for ratings with rewards, or filter unhappy people away from the review prompt. Fake or bought reviews can end the developer account.
- Lead with "AI" in listing copy, or use "assistant" or "companion" anywhere. (Legal pages and the privacy answers still say plainly that the skyling is an AI.)
