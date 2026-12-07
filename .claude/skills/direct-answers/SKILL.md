---
name: direct-answers
description: >
  Write website pages and answers that search and voice tools can lift as a direct answer (featured snippet,
  People also ask, AI summary). Use when adding a question page, rewriting a page that should answer a question,
  or when Search Console shows question searches we do not win.
user-invokable: true
argument-hint: "[the question a student asks]"
---

# Direct answers (AEO)

**Who uses it:** the marketer (questions and words) and the builder (page shape and markup).

## What is true in 2026
Google retired the FAQ rich result in 2026, so FAQ markup shows nothing. Structured data is not required for AI answers. Software-app markup needs a real rating or review, which we do not have yet. So the work is the page itself: a clear question, a short answer first, then the detail.

## Steps
1. **Find real questions.** Search Console queries that start with how, what, can, should. Real student wording from `docs/research/` reports and the survey. Pick questions where we have first-hand knowledge (for example, fitting work shifts around exam week).
2. **One question per page.** The h1 or first h2 is the question in the person's words.
3. **Answer in the first sentence**, under about 40 words, complete on its own. Then short paragraphs, a short list of steps if it is a process, and a plain heading for each part.
4. **Be specific to the situation.** Use a short made-up example labelled as an example. Do not present invented stories as real users.
5. **Show the date** the page was written or last checked, and keep it honest.
6. **Link to the facts page** and to the app only where it truly helps. One calm line, no hard sell.
7. **Markup:** only what is true. Organization and WebSite on the home page. Add MobileApplication only once real ratings exist. Do not add FAQ or HowTo markup expecting a result.
8. **Voice:** read the answer aloud. If it needs the screen, shorten it.
9. Add the page to the sitemap and inspect it in Search Console.

**Example.** Question: "How do I study for finals when I work 25 hours a week?" First sentence: "List your work shifts and exam dates on one calendar first, then place study blocks in the gaps that are at least 45 minutes long." Then three steps and how Skylings shows the clash.

## House rules
- Playbook truth rules. Never "assistant" or "companion". Do not lead with "AI".
- Real numbers only. Do not quote statistics we have not read and linked.
- No em dashes in public copy.
- The answer must help even if the person never uses the app. Never claim a feature the app lacks (no graded-work help, no moving money).

## Decide alone / report after / needs the owner
Alone means without the owner's yes, never without review: every change to the site, the app or the listing still goes through the COO's review gate (`docs/team.md`).
- **Alone, then report:** rewriting an existing page's first sentence, headings, dates, small fixes to question pages that already exist.
- **Needs the owner:** a new page, any new look, advice on health, money or law beyond what the app really does (a legal or expert read), posting answers on other sites under his name, anything paid.

## How to tell it worked
- **Search Console, Performance:** impressions and clicks for the question's queries, and average position. Read after 4 to 8 weeks; new pages take time.
- Whether our page shows as the snippet or source when you search the question yourself (a manual check, logged with the date).
- With zero history, say "no data yet" and do not guess.

## Never
- Keyword stuffing or hidden text, cloaking, or mass-producing near-identical question pages for every course or city (scaled content abuse).
- Invented ratings, reviews, quotes or user counts in markup or copy.
- Pages that answer a question on the surface and only sell.
- Chopping content into odd pieces "for AI"; Google says it is not needed.
