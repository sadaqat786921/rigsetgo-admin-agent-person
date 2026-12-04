# RigSetGo – Support Agent Portal (clickable working design)

A complete, clickable working design of the **Support Agent** role in the RigSetGo Platform (Super Admin) portal, for the Atlanta construction equipment rental marketplace. Front-end only with sample data: no backend, no API keys, no environment variables. It opens directly in Figma Make.

- **User:** Angela Brooks, **Support Agent** at RigSetGo (`ME` in `src/data/seed.ts`, user `U-2`). Invited by Nick, Super Admin. Other Support Agent in the data: Marcus Lee. Finance Officer: David Owens.
- **Role (locked, ready-made):** "Handles assigned support cases and disputes. Refunds only up to their limit." Exactly the access the Platform portal gives this role: **Dashboard, Support & Disputes, Bookings, Deliveries & Tracking, Companies & Users, Payments & Refunds**.
- **Refund limit: $500.** A refund up to $500 is sent straight away. Anything larger becomes a **refund request** for David Owens (Finance) to approve (demo buttons stand in for Finance).
- **Not part of this role:** supplier verification, listings, catalog, compliance documents, reviews (Rachel Kim, Compliance); payouts, credit, reports (David Owens, Finance); fees, staff, audit history, settings, suspending companies or people (Nick, Super Admin). Opening those links shows a "not part of your role" page naming who looks after it.
- **Same design system, layout and sample data as** the Platform Super Admin portal: https://github.com/sadaqat786921/rigsetgo-super-admin-platform
- **Source of truth:** RigSetGo BRD v1.1 (with client comments), the approved user flows in FigJam and the approved navy design.
- **Demo date:** Friday, November 20, 2026 (`TODAY`).

## Demo sign-in

1. Any email and any password on the sign-in screen.
2. Security code **482193**. Three wrong codes lock the account (unlock screen with an "unlock link" demo button).
3. A 4-step welcome tour opens after the first sign-in (re-open it from the profile menu).
4. New staff member? `#/invite` shows Nick's invitation (accept or decline, set up sign-in, then security code).
5. **Reset demo data** is in the profile menu. Demo changes are kept in `sessionStorage` (`rsg-agent-*`).

## Tech

- React 19 + Vite + TypeScript, `HashRouter`. Entry: `index.html` → `src/main.tsx` → `src/App.tsx`.
- Icons: `@tabler/icons-react`. Font: `@fontsource/inter` (400/500/600/700). One font everywhere.
- Plain CSS design tokens and all component styles in `src/styles/app.css` (no Tailwind).
- Images are built into the code in `src/data/images.ts`; every `<img>` uses `img(path)`. Originals stay in `public/images`.
- `npm install` then `npm run dev`. `npm run build` type-checks and builds.

## Structure

```
src/
  main.tsx, App.tsx          routes (HashRouter) + "not part of your role" page (NOT_MINE: section → who looks after it)
  styles/app.css             design tokens + every component style
  data/types.ts              data model (+ RefundRequest)
  data/seed.ts               all sample data, TODAY, ME (Angela, refund limit 500), MY_SECTIONS, refund requests
  data/utils.ts              money/date helpers, fee math
  data/rules.ts              routes, my open cases, queue, my waiting refunds, sidebar counts, money split, CSV
  data/actions.ts            refund (capped at captured), agentRefund (≤ $500 sent, above → request), decideRefundRequest (demo Finance)
  store/store.tsx            app state + auth in sessionStorage, update() with history/notification/toast, resetDemo()
  components/Layout.tsx      sidebar (6 sections, short one-line labels, "My day" card), header (search cases/bookings/companies/people/payments, notifications, profile menu), help, tour
  components/ui.tsx, kit.tsx, charts.tsx   shared UI
  pages/Auth.tsx             sign in, security code, locked, accept invitation
  pages/Dashboard.tsx        my cases, queue, late trips, payment problems, my activity
  pages/Support.tsx          cases + disputes: take, take over, hand over, reply, internal note, evidence, resolve, reopen, decide dispute
  pages/Bookings.tsx         bookings list + detail (5 statuses, notes, open a case, cancel with refund within limit or request)
  pages/Deliveries.tsx       trips + live detail, message, open a case
  pages/Companies.tsx        companies and people: view, reset sign-in, reset security code, open a case
  pages/Payments.tsx         payments, retry failed card, refund (limit), refund requests (withdraw, demo Finance approve/decline)
  pages/Account.tsx          my account
```

## Routes and every flow

| Route | Screen | What works |
|---|---|---|
| `#/login`, `#/login/code`, `#/login/locked` | Sign in | Email + password, forgot password, security code, 3 wrong codes lock, unlock link, link to accept an invitation |
| `#/invite` | Accept invitation | Nick's invitation as Support Agent: what the role can and cannot do → Accept → set up sign-in (validation) → security code → tour → dashboard. "This invitation is not for me" → confirm → declined |
| `#/` | Dashboard | KPIs (my open cases + waiting for my reply, new in queue, deliveries late, my refunds waiting for Finance); high-priority banner; **My cases** (high first, "Your reply needed" / "Waiting on customer"); **New in the queue**; **Running late**; payments contractors may ask about; my recent activity |
| `#/support`, `#/support/:id` | Support & Disputes | Tabs My cases / New / All open / Disputes / Waiting on customer / Resolved; open a case. Detail: **Take this case** (new), **Take over** (someone else's, reason), **Hand over** (to Marcus Lee or back to the queue, note required); reply to both sides with files; internal notes (only internal on cases that are not mine); evidence; priority; waiting on customer; resolve (reason); reopen; **decide dispute** (refund over $500 → Finance request) |
| `#/bookings`, `#/bookings/:id` | Bookings | Tabs, supplier filter, search, CSV; 5 statuses, money split, payout and invoice shown as information, timeline, internal notes, open a case, cancel with reason and refund (≤ $500 sent; above → Finance request banner) |
| `#/deliveries`, `#/deliveries/:id` | Deliveries & Tracking | Tabs, live map, tickets, message supplier or contractor, open a case |
| `#/companies`, `#/companies/:id` | Companies & Users | Suppliers / Contractors / People; company detail: people with reset sign-in and reset security code, bookings, listings, documents, open a case. No suspend (Nick) |
| `#/payments` | Payments & Refunds | Tabs incl. **Refund requests**; demo bank confirms ACH; retry failed card; refund (capped at what was paid; over $500 → "Send to Finance for approval"); requests: withdraw, demo Finance approves (money refunded) or declines (reason) |
| `#/account` | My account | Profile, notifications (new case in queue, replies, Finance answers, hand-overs), password |
| `#/verification`, `#/listings`, `#/catalog`, `#/compliance`, `#/reviews`, `#/payouts`, `#/credit`, `#/reports`, `#/fees`, `#/staff`, `#/audit`, `#/settings` | Not part of this role | Names the section and who looks after it |

Everything connects: taking, handing over and resolving cases, refunds and requests update the dashboard, sidebar badges, "My day", bookings, notifications and history.

## Decisions still to confirm with the client

- Refund limit for Support Agents ($500 here) and who approves larger refunds (Finance Officer here).
- Whether Support Agents may cancel bookings (included here, with the refund limit) or only Super Admin.
- Whether a Support Agent can take over another agent's case without asking (here: allowed with a reason, and recorded).
