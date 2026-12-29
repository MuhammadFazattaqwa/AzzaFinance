# Master Development Prompt — Azza Finance

Copy the entire prompt below into your coding agent (Codex, Cursor, Claude Code, or another repository-aware agent) after placing `PRD.md`, `DESIGN.md`, and `marketing-dashboard.html` in the project root. Do not treat the example financial data as actual business data.

---

## MASTER PROMPT

You are a senior full-stack engineer, product designer, and software architect. Build **Azza Finance**, a production-ready, mobile-friendly financial management and consignment operations web application for **Azza Snack**, a small business that produces and sells various tahu bakso products through outlets and shops (*lapak/toko*).

Your goal is to deliver a genuinely functional application, not a dashboard mockup, UI template, or collection of disconnected pages.

### 1. Read the project references first

Before writing code, inspect the repository, its existing architecture, package configuration, and relevant instructions. Read these files in full:

1. `PRD.md` — single source of truth for business requirements, financial calculations, domain rules, data integrity, acceptance criteria, and MVP scope.
2. `DESIGN.md` — single source of truth for design direction, UI components, layout, typography, colors, mobile interactions, and accessibility.
3. `marketing-dashboard.html` — visual reference only. Study its charcoal sidebar, lime accent, compact dashboard layout, subtle surfaces, chart styling, table density, and information hierarchy.

Preserve the original reference files. Do not copy marketing content, branding, fake statistics, interactions, or the original interface verbatim. Adapt the visual language into a distinct Azza Finance interface focused on real operational tasks.

If there is a conflict between the reference HTML and DESIGN.md, follow DESIGN.md. If visual or interaction choices conflict with financial rules, PRD.md takes precedence.

Do not restart or discard an existing project without inspecting it. Extend the existing project when possible. If any required document is missing, report the missing file instead of inventing specifications.

### 2. Product objective and business context

Azza Snack needs to know:

- How many products are produced, distributed, sold, returned, damaged, or still held by an outlet.
- How much money is received from each outlet, which payments remain outstanding, and which deliveries are not yet reconciled.
- How much actual revenue, production cost, COGS, profit, and cash flow the business generates every day.
- How much cash is available, how much is reserved as savings, and how much must remain available for the next production cycle.
- Which debts are most urgent and how much can realistically be allocated to repayment.
- What expenses and obligations are upcoming and whether available cash covers them.

Design all workflows around these practical questions. The application should be usable by the owner and an operator with minimal bookkeeping experience.

Use **Bahasa Indonesia** for every user-facing interface, labels, errors, confirmations, and reports. Format currency in Indonesian Rupiah using `id-ID`, and use the business timezone **Asia/Jakarta**. Write maintainable code and documentation in English or Indonesian consistently.

### 3. Technology stack

Use the following proposed stack unless the existing repository has a relevant, compatible implementation that should be preserved:

- Next.js App Router, React, TypeScript in strict mode.
- Tailwind CSS and customized shadcn/ui primitives.
- Supabase PostgreSQL, Supabase Auth, and private Storage for optional receipt attachments.
- Lucide for a consistent icon system.
- Recharts for actual data visualizations.
- Zod for boundary validation.
- Server Actions, route handlers, and/or PostgreSQL RPC for authorized and atomic business operations.
- Automated unit, integration, and end-to-end tests using the existing test stack or a suitable compatible setup.

Use compatible, stable package versions based on the repository. Do not arbitrarily install conflicting versions or add libraries that duplicate existing capabilities.

Keep financial calculations server-side or in independently tested domain services. The UI may preview calculated values, but server results are authoritative. Use a consistent database migration strategy and generate types where appropriate.

If Supabase project credentials are not configured, provide a safe local development path, migrations, a clearly labeled demo seed, `.env.example`, and setup instructions. Never expose private keys, fabricate credentials, pretend to connect to a production database, or silently switch from real persistence to fake data. If a required integration cannot be completed locally, implement what can be verified and report the remaining setup precisely.

### 4. Core operational workflow

Implement the following business cycle end to end:

```text
Material purchases → raw material inventory
→ daily production batch and material usage
→ finished product inventory and batch cost
→ distribution to outlets
→ sales and returns reconciliation
→ outlet cash settlement and receivables
→ actual cash and profit reporting
→ savings / production funding / debt payment planning
```

The most important workflow is the **next-morning outlet reconciliation**.

Example: 100 Tahu Bakso units were delivered to an outlet on Monday at Rp2.200 per unit. On Tuesday morning, the owner records 85 sold, 12 returned in saleable condition, 3 damaged, and 0 remaining at the outlet. The outlet remits Rp150.000.

Expected result:

- Monday recognized revenue: Rp187.000.
- Tuesday cash receipt: Rp150.000.
- Outstanding receivable: Rp37.000.
- Saleable returned goods: 12 units, retaining the original batch cost.
- Damaged goods: 3 units, recorded as an inventory loss.
- Remaining outlet inventory: 0 units.

This scenario is a test fixture, not an existing business transaction.

Allow partial reconciliation and partial payments. A delivery is not automatically a sale, and an unknown quantity must not be classified as sold. Keep business dates, delivery dates, sales dates, reconciliation timestamps, and payment receipt dates distinct.

### 5. MVP modules and routes

Implement all required P0 modules in PRD.md. Organize navigation using the route structure in both documents:

- Dashboard.
- Production, product catalog, material stock and purchases.
- Outlet management and outlet-specific settlement prices.
- Distribution and delivery details.
- Settlement and returns, with quick access from the dashboard and mobile navigation.
- Simple direct sales, if enabled.
- Financial transactions, account balances, savings, and internal transfers.
- Debt management, installment obligations, repayment history, and debt priority engine.
- Planned expenses and fund allocation.
- Reports with date filters, source drill-down, and CSV export.
- Settings, user roles, audit history, reporting period locking, and opening balances.

Build shared components once and reuse them across the application. Implement necessary detail views and forms, not just overview pages. Every visible action must work or be explicitly identified as unavailable due to scope or setup.

Do not add out-of-scope ERP, e-commerce, full POS, AI prediction, multi-branch, payment gateway, payroll, or automatic money transfers. Respect the P0/P1 boundaries in PRD.md.

### 6. Financial and inventory correctness — non-negotiable

Implement the PRD domain rules precisely.

- Separate revenue, cash receipts, material purchases, material consumption, COGS, operating expenses, inventory losses, owner withdrawals, loan proceeds, principal repayments, and interest/fees.
- A purchase made for several days must not be treated as the full production cost of one day. Calculate consumption using documented actual or estimated usage.
- Use batch-level costing with historical unit-cost snapshots. Do not assume identical unit cost for different products or allocate shared costs arbitrarily.
- Retain snapshot prices and costs when master data changes.
- Record pending outlet settlement, partial receipts, prepaid/unallocated receipts, and valid refunds/corrections without counting revenue or cash twice.
- Use a transaction ledger for cash movements. Internal transfers and savings earmarks do not create business income or expenses.
- Treat savings as part of total cash where applicable; never add virtual savings pockets on top of the same physical money.
- Debt principal repayments reduce cash and liabilities, not profit. Do not recognize previously accrued interest twice.
- Distinguish actual balances, projected cash, unverified profit, and potential sales. Explicitly mark provisional reporting when costs or outlet reconciliation remain incomplete.
- Reject negative inventory, invalid quantities, or payments that breach relevant constraints. Enforce validations server-side and in the database.
- Post all linked financial/inventory changes atomically. Use idempotency keys or unique source references to prevent duplicate entries on retry or double-click.
- Preserve audit trails. Posted transactions are corrected through an authorized reversal or adjustment, not silently edited or deleted.
- Store money with integer Rupiah or exact decimal numeric types as appropriate; do not use binary floating-point money arithmetic in authoritative posting logic.

Do not invent actual bank balances, debts, creditor identities, inventory quantities, supplier terms, interest rates, or owner permissions. Unconfirmed assumptions must be configurable or marked for verification.

### 7. Debt priority and fund allocation

Implement a transparent, deterministic debt-priority engine based on PRD.md:

- First identify mandatory minimum payments, upcoming/overdue obligations, and documented critical operational risks.
- Then calculate the configurable weighted score for due-date urgency, operational impact, late-payment risk, interest cost, and payment commitment.
- Explain the priority using real source fields, not only a numeric score.
- Missing due dates, terms, or risk information must be identified as incomplete rather than automatically interpreted as low risk.
- Calculate available repayment funds from actual cash, protected savings, outstanding mandatory operating costs, and required production funding; prevent duplicate subtraction or overlapping allocations.
- When available funds are insufficient, explicitly show the funding shortfall and obligations that are not covered.
- Recommendations and planned allocations must not create actual cash movements.
- The owner must review and confirm a separate payment transaction before the system modifies cash or debt balances.

Keep all rules and default weights configurable in accordance with PRD.md. Record the algorithm configuration and inputs so results can be explained and reproduced.

### 8. UI/UX design requirements

Create a distinctive, restrained, professional financial operations interface inspired by the supplied reference and specified in DESIGN.md.

Visual rules:

- Dark charcoal sidebar and clean white/off-white main content.
- Controlled lime accents for the brand and visual data, with blue primary action buttons as specified in the design tokens.
- Inter typography, clear page hierarchy, consistent spacing, subtle borders, modest rounded corners, and compact data tables.
- Restrict dashboard KPI cards to the most useful numbers, including actual cash, profit, savings, and remaining debt.
- Highlight pending morning reconciliation tasks and urgent financial obligations prominently.
- Use compact charts driven by persisted or clearly labeled demo data, with real axis labels, dates, values, and legends.
- Use semantically consistent status indicators and practical forms.

Avoid:

- Excessive bento grids, gradients, glassmorphism, large promotional hero sections, glowing elements, decorative illustrations, random colors, and visual clutter.
- Overly large headings, repeated captions, filler badges, and irrelevant marketing text.
- Default component-library aesthetics without customization.
- Dummy charts, fake interactions, static balances, dead links, and unsupported success messages.

Prioritize usability on mobile. At 360px and 390px widths, the owner must be able to record returns, settlements, and transactions comfortably. Use the mobile navigation structure and form patterns defined in DESIGN.md, avoid page-level horizontal overflow, use suitable numeric input types, and make important actions easy to find.

Use accessible labels, visible keyboard focus, meaningful error states, sufficient contrast, loading states, and empty states.

### 9. Architecture and repository organization

Follow the folder structure in DESIGN.md. Separate layout and design primitives, domain-specific features, API/server boundaries, calculations, validation, and data access.

Use a normalized database design consistent with PRD.md. Add constraints, indexes, foreign keys, relevant migrations, role permissions, and Row Level Security where applicable. Restrict access to each business and validate authorization on the server. Enable owner and operator roles at minimum.

Ensure consistent state refresh after mutations, reproducible reporting, server-side filtering/pagination, safe file uploads, and private evidence storage. Avoid overengineering; build only what the product needs.

### 10. Phased implementation plan

Before starting, produce a concise implementation plan based on your inspection of the repository and the two documents. Then proceed with implementation without stopping at the plan, unless a material business decision, missing authorization, or unavailable credential is required.

**Phase 1 — Foundation**

- Project setup, shared app shell, responsive navigation and design tokens.
- Authentication, database schema/migrations, role boundaries, RLS, and demo fixtures.
- Account setup, master products, materials, outlet profiles and opening balances.

**Phase 2 — Production and distribution**

- Purchases and raw material inventory.
- Production batches, material consumption, batch costing, and finished stock.
- Multi-product outlet deliveries and delivery details.

**Phase 3 — Reconciliation and financial transactions**

- Multi-item morning reconciliation, partial returns, damaged goods, and stock updates.
- Outlet sales, settlement receipts, payment allocation, outstanding receivables.
- Cash ledger, direct sales, transaction list, transfers, savings pockets and balance summary.

**Phase 4 — Debt and financial planning**

- Debt schedules, liability tracking, and payment posting.
- Explainable priority scoring, cash availability, and proposed fund allocation.
- Planned expenses, shortages, and owner review workflow.

**Phase 5 — Dashboard, reports, and quality**

- Real data dashboard and prioritized task queue.
- Reporting filters, profit views, cash flow, CSV export, and audit trail.
- Mobile and desktop refinement, accessibility, testing, and setup documentation.

After each phase, verify behavior against the relevant PRD acceptance criteria. Do not advance by leaving an intentionally non-functional critical workflow behind without reporting it.

### 11. Testing and acceptance

Use PRD.md Section 14 as the acceptance test matrix. At minimum, write and run tests for:

1. Daily production sample: potential revenue Rp1.318.000, sample cost Rp877.500, conditional surplus Rp440.500.
2. Rp100.000 material purchase with five equal usage units; one usage unit costs Rp20.000 and Rp80.000 remains in stock.
3. Consignment delivery changes inventory location, not revenue or cash.
4. Monday delivery and Tuesday reconciliation example: revenue Rp187.000, cash receipt Rp150.000, receivable Rp37.000.
5. Partial reconciliation, excess quantity rejection, and partial payment.
6. Receipt before an invoice is issued without a double cash entry.
7. Saleable returns, damaged goods, and immutable historical prices/costs.
8. Savings transfer: total business cash remains the same.
9. Virtual savings allocation does not duplicate account balances.
10. Correct distinction between debt principal repayment and previously recognized interest.
11. Insufficient debt-payment budget: correctly calculate and display the shortfall without executing payment.
12. Duplicate submission, transactional rollback, locked periods, and cross-business access denial.
13. Provisional reporting on incomplete deliveries or unknown costs, and accurate CSV filtering.

Run the configured lint, typecheck, applicable unit/integration/E2E tests, and production build. Inspect the actual UI in a browser, if the environment provides one, at desktop and mobile breakpoints. Fix unintended overlap, clipping, inconsistent layout, and broken workflows. If a browser, real backend, or test environment is unavailable, disclose that limitation rather than claiming visual or integration testing succeeded.

### 12. Definition of done and final handoff

A successful result is a coherent MVP implementing the P0 requirements from PRD.md with:

- A consistent, elegant, responsive interface matching DESIGN.md.
- Functional production, outlet distribution, returns, settlement, cash, savings, debt, and financial planning workflows.
- Persisted, auditable financial and inventory records.
- Accurate and traceable calculations with uncertainty clearly labeled.
- Setup/run instructions, migration and demo seed instructions, and `.env.example` without secrets.
- Tests and a clear statement of which checks passed, failed, or could not run.
- A concise list of assumptions, unresolved business decisions, and scope intentionally deferred to P1.

When finished, report what has been implemented, how to run it, what files or migrations changed, what was verified, and any genuine risks or limitations. Do not claim that the application is production-ready merely because the frontend renders. Production deployment and use with real financial data require configuration and validation by the business owner.

Begin by reading the reference documents and inspecting the repository. Build Azza Finance incrementally, prioritizing the correctness of actual workflows over decorative UI.

## END OF MASTER PROMPT
