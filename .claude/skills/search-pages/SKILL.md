---
name: search-pages
description: >
  Make the Skylings website easy for Google and Bing to find, read and index: titles, descriptions, canonical tags,
  robots.txt, sitemap, redirects and the move from lifeflowweb.com to skylingsapp.com. Use before the domain move,
  when adding or changing any public page, and when Search Console shows pages not indexed.
user-invokable: true
argument-hint: "[page or change]"
---

# Search pages (SEO)

**Who uses it:** the builder (files, redirects, tags) and the marketer (words). The owner clicks the one-time verification steps.

## Steps
1. List the public pages: home, privacy, terms, support. Each needs one clear job and one main question it answers.
2. **Title** (about 60 characters) and **description** (about 150): say what the app is and who it is for, in plain words. Put the name once. They must match the home page's real content.
3. **Canonical tag** on every page pointing to its own final address on skylingsapp.com. One address per page, with or without www, not both.
4. **robots.txt** at the site root: allow the normal search bots, point to the sitemap, block nothing public. Remove any development block.
5. **sitemap.xml** listing only real, indexable pages, kept current.
6. **Headings:** one h1 per page, h2 for each question or section, text in the page (not only in images).
7. **Domain move (once):** verify old and new domains in Search Console and Bing Webmaster Tools first. Map each old URL to its matching new URL. Use permanent redirects (301 or 308), one hop, never all to the home page. Then submit Change of Address for the old domain and the new sitemap. Keep redirects for at least a year. Change nothing else that week. Keep the app's universal-link file answering on both domains.
8. Tag every link we post with a campaign tag (source, medium, campaign) so visits can be told apart.
9. After a change, ask Search Console to inspect the URL, and check it again in two weeks.

**Example.** Home title: "Skylings: a day planner for students with classes, shifts and money". Description: "Skylings puts your classes, work shifts, due dates and money on one sky, and your skyling spots the clash and offers the fix."

## House rules
- Playbook truth rules apply: claim only what the app does today. Never "assistant" or "companion". Do not lead with "AI".
- Real numbers only. No invented ratings, user counts or awards.
- No em dashes in titles, descriptions or page copy.
- Same wording for the product on every page and in the store listing.

## Decide alone / report after / needs the owner
Alone means without the owner's yes, never without review: every change to the site, the app or the listing still goes through the COO's review gate (`docs/team.md`).
- **Alone, then report:** titles and descriptions, canonical tags, sitemap and robots.txt fixes (built by LF Main's builders, through the gate), redirect repairs, fixing broken links, small copy edits on existing pages.
- **Needs the owner:** the domain move itself and DNS (the rename is one planned job), a new page or a new look, any paid tool or link buying, anything posted under his name on other sites, legal pages' wording.

## How to tell it worked
- **Search Console, Pages report:** the count of indexed pages on the new domain, and no growing "not indexed" list. Read after 1 to 2 weeks, then monthly.
- **Search Console, Performance:** impressions and clicks for queries. Expect weeks of wobble after a move. With no history, "no data yet" is a valid answer.
- Bing Webmaster Tools: the same two counts.

## Never
- Keyword stuffing, hidden text, cloaking, doorway pages, sneaky redirects, or mass thin pages made by AI (Google's spam policies).
- Redirect many unrelated pages to the home page, or leave a noindex or robots block from development.
- Change design, URLs and domain in the same week.
- Run rank-check scrapers against Google.
- Buy links or trade fake mentions.
