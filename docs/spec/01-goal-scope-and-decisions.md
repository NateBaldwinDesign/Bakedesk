## 1. Goal, scope and decisions

**Goal:** a free, phone-first app that a home baker runs on their own Google account. It covers a public order form, immediate payment instructions with manual full-payment verification, an availability calendar, order tracking, and a goods catalog whose photos and recipes live in the baker's Google Drive. It adds two print outputs Bakesy lacks: an **Open Orders sheet** (who ordered what, with details) and a **Bake List** (total quantity of each item to bake). v1 serves one shop, the owner's. The code keeps the shop ID as a parameter so more shops can be added later without a rewrite.

**Why these features:** the research ranked these baker pains highest: orders scattered across DMs, unpaid or abandoned orders, unpaid time on inquiries, incomplete order details, overbooking, and weak pricing and records. Each feature below answers one of them.

**Why one shop, and why a private backend:** Google offers no free way for a public web form to write into someone's Sheet without that person's credentials. So the baker runs a small private backend (Google Apps Script) inside their own Google account, set up once in about 15 minutes. Supporting many bakers would stay free but needs a setup wizard, a template Sheet and a shop switcher, so v1 serves one shop. The upside: no server to pay for, no shared database, and customer data never leaves the baker's Google account.

| Topic | Decision | Status |
| --- | --- | --- |
| Hosting | GitHub Pages from a public repo, deployed by GitHub Actions (the owner wrote 'hub pages'; GitHub Pages assumed) | ✅ |
| Front end | Vite + React + TypeScript | ✅ |
| UI layer | Mantine 9: core, hooks, form, dates, notifications, modals, store | ✅ |
| Color engine | Chromagentic generates every color; installed from GitHub, pinned to a commit | ✅ |
| Shop theme | Each baker picks one accent color, saved in their Sheet; the full palette is generated from it | ✅ |
| Default look | Rust red accent (`#A4462A`) with gray chrome that has a barely-there warm hint (D-071; was deep olive `#4F5D2F`) | ✅ |
| Neutrals | Softly tinted by the baker's accent so the whole UI matches it | ✅ |
| Color modes | Light and dark (system setting, or a per-device choice) | ✅ |
| Where colors are built | In the shop's Apps Script, sent with storefront and invoice data | ✅ |
| Users | One shop (the owner's) in v1; more shops later; no shared server | ✅ |
| Site layout | Home page `#/` is the customer storefront; `#/admin` is the baker's admin, locked behind Google sign-in; a small 'Baker sign-in' link in the storefront footer | ✅ |
| Site settings | GitHub repository variables (`SHOP_URL`, `GOOGLE_CLIENT_ID`), read when the site builds; no code edits | ✅ |
| Storefront content | Admin manages About, Policies and FAQ, contact and social links, featured goods and drag-to-reorder goods | ✅ |
| Database | A Google Sheet in the baker's Drive that they can open and edit | ✅ |
| Goods catalog | One Sheet row per good with name, description, Drive image and a Google Doc recipe | ✅ |
| Admin login | Google sign-in | ✅ |
| Order intake | Public customer form and manual entry | ✅ |
| Payments | Venmo, Zelle and Cash App details on an invoice page, plus a printable receipt | ✅ |
| PayPal as a fourth payment method (it already appears in Settings and the invoice page) | Optional, off unless a handle is set | ⚠️ |
| Owner alerts | Email and iPhone push (method chosen in the Phase 0 spike) | ✅ |
| Device | iPhone, installed as a PWA from Safari | ✅ |
| Owner setup of about 15 minutes is acceptable | Step-by-step guide in `docs/SETUP.md` | ✅ |
| Open orders | Verified, fully paid orders only; unpaid work remains in Requests (D-184) | Confirmed |
| Flavors and sizes | Optional options per good, totaled separately on the Bake List | ⚠️ |
| Customer contact | Name plus at least one of email or phone | ⚠️ |
| Recipe storage | Google Doc holds the method; Sheet rows hold ingredient quantities | ⚠️ |
| Reviews, discount codes, dashboard | Late-phase extras | ⚠️ |

**Out of scope for v1:** card processing, shipping or delivery logistics, tax filing, a marketplace, SMS (not free), customer accounts, in-app customer chat, native apps, a shared multi-tenant server, high-contrast and low-contrast color schemes, customer-chosen colors, custom fonts beyond the one heading font (D-042).

**Deliberate improvements over Bakesy:** line-level options so the Bake List totals by flavor; built-in Open Orders and Bake List prints; an 'I sent payment' button that alerts the baker; a 'send by text' share sheet with a prefilled message; per-date stock limits and a daily order cap that reserve capacity as requests arrive; all data, photos and recipes usable directly in Sheets, Drive and Docs; and a one-color shop theme that stays readable in light and dark mode whatever color the baker picks.

