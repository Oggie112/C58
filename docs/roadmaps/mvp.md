---
description: C58 events landing page — Sanity CMS to Next.js, deployed on Vercel
---

# C58: MVP Roadmap

|          | Status                                          | Next Up                        | Blocked                          |
| -------- | ----------------------------------------------- | ------------------------------ | -------------------------------- |
| **FN**   | ✅ Scaffold, Tailwind, env vars done            | —                              | —                                |
| **CMS**  | ✅ Schema, client config, TS types, queries, fetch utilities, navLinks, posts, featuredUpdate, blogList done | — | —                                |
| **UI**   | ✅ All blocks, nav, footer, slug routing, responsive layout, featuredUpdate, blogList, PostCard, post detail pages done | — | —                                |
| **QA**   | ✅ Error handling, edge cases, Jest fetch tests, component tests done | — | —                                |
| **DX**   | ✅ Env vars, SEO (metadata, sitemap, one `<h1>` per page, Event/Organization structured data), Draft Mode, CMS docs, README done | Search Console + home page intro (content) | Custom domain (pending client)   |

---

## Contents

- [Milestones](#milestones)
  - [Milestone 1: Foundation](#m1)
  - [Milestone 2: CMS Integration](#m2)
  - [Milestone 3: UI / Components](#m3)
  - [Milestone 4: Launch Ready](#m4)
  - [Milestone 5: Polish & Completeness](#m5)
- [Progress Map](#map)
- [Periodic Checks](#periodic-checks)
- [Out of Scope](#out-of-scope)

---

<a name="milestones"></a>

## Milestones

---

<a name="m1"><h3>Milestone 1: Foundation</h3></a>

> [!IMPORTANT]
> **Goal:** Project scaffold, tooling, Sanity schema, and local dev environment fully working.

<a name="m1-doing"><h4>In Progress (Milestone 1)</h4></a>

<a name="m1-todo"><h4>To Do (Milestone 1)</h4></a>

<a name="m1-blocked"><h4>Blocked (Milestone 1)</h4></a>

<a name="m1-done"><h4>Completed (Milestone 1)</h4></a>

- [x] 1FN.1. Next.js + TypeScript scaffold in /web
- [x] 1FN.2. Tailwind CSS v4 configured
- [x] 1FN.3. Sanity Studio configured in /studio
- [x] 1FN.4. Axios installed
- [x] 1CMS.1. Sanity schema: document types (page, event, post, teamMember, siteSettings)
- [x] 1CMS.2. Sanity schema: page builder block types (hero, nextEvent, featuredPost, eventList, richText, team, contact, image)
- [x] 1CMS.3. Sanity schema: shared objects (bgMedia) + siteSettings singleton wiring
- [x] 1DX.1. Set up environment variables and confirm local dev working (web + studio)
- [x] 1CMS.4. Sanity schema: featuredUpdateBlock (heading, contentType radio, conditional post reference)
- [x] 1CMS.5. Sanity schema: blogListBlock (heading)

---

<a name="m2"><h3>Milestone 2: CMS Integration</h3></a>

> [!IMPORTANT]
> **Goal:** Sanity data flows into Next.js — client configured, queries written, types defined, fetch utilities tested.

<a name="m2-doing"><h4>In Progress (Milestone 2)</h4></a>

<a name="m2-todo"><h4>To Do (Milestone 2)</h4></a>

<a name="m2-blocked"><h4>Blocked (Milestone 2)</h4></a>

<a name="m2-done"><h4>Completed (Milestone 2)</h4></a>

- [x] 2CMS.1. Sanity client config in /web (project ID, dataset, API version)
- [x] 2CMS.2. GROQ queries for page builder content
- [x] 2CMS.7. TypeScript types/interfaces matching Sanity schema
- [x] 2CMS.3. GROQ queries for events collection
- [x] 2CMS.5. GROQ query for site settings singleton
- [x] 2CMS.6. next-sanity-based data-fetching utilities
- [x] 2QA.1. Jest tests for data-fetching logic (dateFormat + all fetch utilities, 19/19 passing)
- [x] 2CMS.4. GROQ queries for posts collection (ALL_POSTS_QUERY, POST_BY_SLUG_QUERY) + getAllPosts, getPostBySlug fetch utilities
- [x] 2CMS.8. GROQ page-builder projection for featuredUpdateBlock (contentType + post reference resolution)

---

<a name="m3"><h3>Milestone 3: UI / Components</h3></a>

> [!IMPORTANT]
> **Goal:** All page builder blocks rendered as React components, responsive layout, slug-based routing.

<a name="m3-doing"><h4>In Progress (Milestone 3)</h4></a>

<a name="m3-todo"><h4>To Do (Milestone 3)</h4></a>

- [ ] 3UI.17. BlockSection component — extract shared section wrapper + heading pattern (used across NextEventBlock, FeaturedUpdateBlock, BlogListBlock, and others) into a single reusable component

<a name="m3-blocked"><h4>Blocked (Milestone 3)</h4></a>

<a name="m3-done"><h4>Completed (Milestone 3)</h4></a>

- [x] 3UI.1. Page builder renderer (maps block _type to components)
- [x] 3UI.2. Hero block component (bgMedia, overlay text)
- [x] 3UI.3. Next event block component (query-driven, nearest upcoming, error handling)
- [x] 3UI.5. Event list block component (upcoming/past toggle)
- [x] 3UI.6. Rich text block component (portable text renderer)
- [x] 3UI.7. Team block component
- [x] 3UI.8. Contact block component (pulls from site settings, map embed)
- [x] 3UI.9. Image block component
- [x] 3UI.11. Dynamic routing for pages (slug-based)
- [x] 3UI.12. Global navigation component (Sanity-managed navLinks with page references)
- [x] 3UI.10. Responsive layout and global styling (design tokens, fonts, mobile breakpoints, touch targets, Framer Motion)
- [x] 3UI.13. Footer component (social links, privacy policy)
- [x] 3UI.4. Featured post block component — superseded by FeaturedUpdateBlock
- [x] 3UI.14. FeaturedUpdateBlock component (editor chooses next event or featured post, replaces nextEventBlock + featuredPostBlock in page builder)
- [x] 3UI.15. BlogListBlock component (auto-fetches all posts, responsive 1/2/3-col grid)
- [x] 3UI.16. PostCard component (extracted, reusable — mirrors EventCard pattern)

---

<a name="m4"><h3>Milestone 4: Launch Ready</h3></a>

> [!IMPORTANT]
> **Goal:** Production-quality error handling, SEO, deployment, and client-facing CMS documentation.

<a name="m4-doing"><h4>In Progress (Milestone 4)</h4></a>

- [ ] 4DX.2. Deployment to Vercel — deployed, testing + custom domain pending

<a name="m4-todo"><h4>To Do (Milestone 4)</h4></a>

<a name="m4-blocked"><h4>Blocked (Milestone 4)</h4></a>

<a name="m4-done"><h4>Completed (Milestone 4)</h4></a>

- [x] 4QA.1. Error handling and loading states (try/catch in async blocks, null guards)
- [x] 4QA.2. Edge cases (empty content, missing images, no events, undefined optional fields)
- [x] 4DX.1. SEO basics — dynamic generateMetadata(), per-page OG tags, fallback chain, metadataBase
- [x] 4DX.4. Next.js Draft Mode — secret token, route handler, authenticated Sanity client
- [x] 4CMS.2. Sanity Presentation Tool (`@sanity/presentation`) — live in-Studio preview panel
- [x] 4DX.3. Client CMS usage documentation
- [x] 4CMS.1. `@sanity/orderable-document-list` plugin for team member drag-and-drop reordering — switched team block to query-based (auto-fetches all members by orderRank)

---

---

<a name="m5"><h3>Milestone 5: Polish & Completeness</h3></a>

> [!IMPORTANT]
> **Goal:** Close the gaps identified post-handover — complete content routing, improve test coverage, surface errors to users, and finalise developer documentation.

<a name="m5-doing"><h4>In Progress (Milestone 5)</h4></a>

<a name="m5-todo"><h4>To Do (Milestone 5)</h4></a>

- [x] 5QA.1. Component tests — Jest + React Testing Library for `EventCard` and `PostCard`; className assertions cover conditional rendering, animation triggers, and link routing. Playwright deferred; Jest sufficient for MVP coverage.

<a name="m5-blocked"><h4>Blocked (Milestone 5)</h4></a>

<a name="m5-done"><h4>Completed (Milestone 5)</h4></a>

- [x] 5UI.1. Post detail page — `app/posts/[slug]/page.tsx` with `generateStaticParams`, `getPostBySlug` fetch, and portable text renderer; PortableText components extracted to `lib/portableTextComponents.tsx`
- [x] 5UI.2. PostCard links — `PostCard` wrapped with `Link` to `/posts/[slug]`; applies to BlogListBlock, FeaturedUpdateBlock, and hero modal
- [x] 5DX.1. Root README — setup instructions, environment variables, local dev commands, deployment notes
- [x] 5QA.2. Error UI — `BlogListBlock` shows inline fallback for fetch errors and empty state; `NextEventBlock` and `FeaturedUpdateBlock` silent-null intentionally (hero button gates on data)
- [x] 5DX.2. CMS Guide Studio tool fixes — installed `remark-gfm` for table/list rendering, moved `CmsGuide` from `plugins` to `tools` array, added `ul`/`ol`/`li` component overrides; expanded guide content to cover social links and privacy policy page fields
- [x] 5DX.3. SEO foundations (`feat/seo-foundations`, 2026-11-25) — from an external SEO audit (23 Nov 2026), whose technical findings were checked against the code first: it was wrong that events had no pages (they existed, but nothing linked to past ones), that there was no analytics (Vercel Analytics, cookieless), and that the Pigtails menu loaded late (it's a single image — left for now)
  - **Sitemap** (`app/sitemap.ts`): every published page, event, post and talent with `lastmod`, from one Sanity query; `robots.txt` points at it in production only. **Rendered per request** (`connection()`, `fix/sitemap-dynamic`), its Sanity data cached for at most an hour. Found in production that a cached sitemap never refreshed: pages updated on publish, but neither `revalidatePath('/', 'layout')`, a later `revalidatePath('/sitemap.xml')` (#66) nor a one-hour `cacheLife` (#67) replaced the copy built at deploy (still served as a cache hit over an hour later). Cause not established; sitemaps are fetched rarely, so per-request rendering costs nothing that matters. Submitted in Search Console 2026-11-26
  - **One `<h1>` per page** (`lib/pageHeading.ts`): an editor's Heading 1 in Rich Text wins; otherwise the first block that renders a heading. Studio warns on more than one Heading 1
  - **Past event cards** link to their pages ("View event")
  - **Structured data** (`lib/structuredData.ts`, `JsonLd`): Event JSON-LD on event pages (UK start with BST/GMT offset, venue name and address, offers per tier), Organization JSON-LD on the home page; `<` escaped so Sanity content can't close the script tag
  - **Event fields:** "Location" relabelled "Venue name" (key unchanged); new `venueAddress` (pre-filled from Site Settings on new events, shown on the event page with a Maps link, never assumed by the site) and `doorsTime` (24-hour, for structured data)
  - **Still to do (content, off-site):** home page intro (Rich Text with a Heading 1), venue address and doors time on existing events, page descriptions, Search Console + sitemap submission, partner backlinks and local listings; Pigtails menu as text

---

<a name="map"><h3>Progress Map</h3></a>

```mermaid
---
title: Progress Map
---
graph TD

m1["`**Milestone 1**<br/>Foundation`"]:::mile
m2["`**Milestone 2**<br/>CMS Integration`"]:::mile
m3["`**Milestone 3**<br/>UI / Components`"]:::mile
m4["`**Milestone 4**<br/>Launch Ready`"]:::mile

m1 --> m2 --> m3 --> m4 --> m5

4DX.2["`*4DX.2*<br/>**DX**<br/>Vercel deployment`"]:::open
m5["`**Milestone 5**<br/>Polish & Completeness`"]:::mile
5QA.1["`*5QA.1*<br/>**QA**<br/>Component & page tests`"]:::open

m5 --> 5QA.1

classDef default fill:#f9f
classDef open fill:#ff9
classDef mile fill:#9ff
```

---

<a name="periodic-checks"></a>

## Periodic Checks

Not milestones: things to revisit every month or two, or when a trigger below happens. Last reviewed 2026-12-08.

- [ ] **Sanity Studio 5 → 6.** Studio is on 5.31 (`maintenance-v5`; no 5.x release since August 2026). The latest majors of `sanity-plugin-media` (v7) and `@sanity/orderable-document-list` (v3) need Studio `^6.27`, so plugin fixes will increasingly skip v5. Checked 2026-12-07: no config changes needed (we use none of the removed options), but a dry run audited **worse** (26 findings, 10 high vs 23 and 6 today), all Sanity CLI tooling. **Do it when:** a fix we need is v6-only, a Studio 5 security issue goes unpatched, or before moving to 7. **Test:** search (new `groq2024` default), rich-text editing (new editor engine), orderable lists, Media, Presentation with draft mode on and off. Merging deploys the Studio (`deploy-studio.yml`)
- [ ] **Sanity 7 (Studio and site).** In pre-release (`next-major`); needs **React 19.3+** and **Node 24.11+**. `web/` is already on React 19.3.1. `next-sanity` 13's peer range already accepts `^7.0.0-0`, which is what broke `npm audit fix` in `web/` (PR #80): watch that npm doesn't pull a pre-release in. **Do it when:** 7 is stable and `next-sanity` and our plugins support it; Studio 6 first
- [ ] **Next.js security releases.** Roughly monthly in 2026, often in Cache Components and `use cache`, which the site uses throughout. Check the [Next.js blog](https://nextjs.org/blog) and stay on the latest 16.x patch (16.5.1 as of 2026-12-07). `npm audit` only flags them once we're behind
- [ ] **Supabase CLI.** Pinned at **3.6.0** in `web/`'s `db:*` scripts (run through `npx`, not a dependency), so new releases never arrive unannounced — v3 quietly changed `db push` to target the local stack. Bump all three by search, read the changelog for changed defaults, and run `npm run db:status` to check it still reaches production. A release Windows Smart App Control blocks: stay on the previous one
- [ ] **`npm audit` in `web/` and `studio/`.** Remaining findings are Sanity CLI tooling the site never imports (PRs #80, #81). Never `--force`: it downgrades `next-sanity` and `sanity`

<a name="out-of-scope"></a>

## Out of Scope (for MVP)

- Authentication / ticketing
- Payment processing
- Email notifications
- Analytics
- Event detail page
