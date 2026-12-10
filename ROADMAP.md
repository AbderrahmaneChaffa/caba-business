# Caba Business - Development Roadmap (Summary)

**Version:** 1.1  
**Last Updated:** December 8, 2026  
**Current Phase:** 2 - Project Initialization (COMPLETE)  
**Next Phase:** 3 - Auth, Workspaces, Tenant Isolation

---

## Timeline Overview

```
Dec 2026                    Jan 2027                    Feb 2027
┌─────────────────────────────────────────────────────────────────────────────┐
│ Phase 0-1: Analysis & Architecture  ████████████  (COMPLETE - Dec 8)        │
│ Phase 2: Project Initialization     ████████████  (COMPLETE - Dec 8)        │
│ Phase 3: Foundation & Auth          ████████████  (Week 1-2)                │
│ Phase 4-5: Core Business Logic      ████████████████  (Week 3-5)            │
│ Phase 6: Financial Engine           ████████████  (Week 6)                  │
│ Phase 7: Inventory & Sales          ████████████████  (Week 7-8)            │
│ Phase 8-9: Dashboard, UI, PWA       ████████████████  (Week 9-10)           │
│ Phase 10-11: AI, Voice, OCR         ██████████████████  (Week 11-13)        │
│ Phase 12: Subscriptions & Payments  ████████████  (Week 14)                 │
│ Phase 13-14: Hardening & Deploy     ████████████  (Week 15-16)              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Phase Details

### Phase 0-1: Analysis & Architecture ✅ DONE
**Duration:** 3 days  
**Deliverables:** 10 architecture documents  
**Status:** Complete

### Phase 2: Project Initialization ✅ DONE
**Duration:** 2 days  
**Completed:** December 8, 2026  
**Deliverables:**
- Docker infrastructure (7 services)
- Laravel 13 modular backend scaffold
- React 18 + TypeScript + Vite frontend scaffold
- PWA configuration
- CI/CD pipeline
- Developer scripts
- Documentation

### Phase 3: Auth, Workspaces, Tenant Isolation (Week 1-2)
**Duration:** 5 days  
**Target:** Week 1-2 (Dec 9-20)  
**Tasks:**
- [ ] User registration, login, email verification
- [ ] Two-factor authentication (TOTP)
- [ ] Workspace CRUD, member invitations
- [ ] Role-based access control (5 roles)
- [ ] **Tenant isolation middleware + global scopes**
- [ ] **Automated cross-tenant isolation tests**
- [ ] Workspace settings (currency, language, timezone)

### Phase 4: Trips, Suppliers, Products, Purchases (Week 3-4)
**Duration:** 7 days  
**Target:** Week 3-4 (Dec 23 - Jan 5)  
**Tasks:**
- [ ] Trip management (4 statuses, budget, summary)
- [ ] Supplier management (contacts, history)
- [ ] Product management (variants, units, images)
- [ ] Purchase management (multi-currency, items, payments)
- [ ] Unit conversion system (carton ↔ pieces)

### Phase 5: Expenses & Exchange Rates (Week 5)
**Duration:** 5 days  
**Target:** Week 5 (Jan 6-10)  
**Tasks:**
- [ ] 12 default expense categories
- [ ] Expense CRUD with allocation
- [ ] **Allocation engine (6 methods)**
- [ ] Currency management (7 default + custom)
- [ ] Exchange rate types (official, actual, custom, transaction)
- [ ] Currency exchange notebook

### Phase 6: Financial Calculation Engine ⭐ (Week 6)
**Duration:** 5 days  
**Priority:** CRITICAL  
**Target:** Week 6 (Jan 13-17)  
**Tasks:**
- [ ] Landed cost calculation
- [ ] Unit cost calculation
- [ ] Margin/markup formulas
- [ ] Price suggestion engine (6 margin tiers + custom)
- [ ] Algerian rounding (nearest 50 DZD)
- [ ] Multi-unit simulation
- [ ] Profitability snapshots (trip, product, period)
- [ ] **Extensive automated financial tests**

### Phase 7: Inventory & Sales (Week 7-8)
**Duration:** 7 days  
**Target:** Week 7-8 (Jan 20-31)  
**Tasks:**
- [ ] Warehouses, inventory batches
- [ ] FIFO & Weighted Average costing
- [ ] Stock movements, adjustments, transfers
- [ ] Low stock alerts
- [ ] Customer management
- [ ] Sales with multi-unit, invoices
- [ ] COGS calculation (FIFO/WAC)
- [ ] Returns & refunds

### Phase 8: Dashboard & Reporting (Week 9)
**Duration:** 5 days  
**Target:** Week 9 (Feb 3-7)  
**Tasks:**
- [ ] KPI dashboard (purchases, expenses, revenue, profit)
- [ ] Charts (Recharts): trends, comparisons
- [ ] Trip profitability comparison
- [ ] PDF/Excel exports
- [ ] Drill-down to records

### Phase 9: Responsive UI & PWA (Week 10)
**Duration:** 5 days  
**Target:** Week 10 (Feb 10-14)  
**Tasks:**
- [ ] Desktop layout (sidebar + top nav)
- [ ] Mobile layout (bottom nav + drawer)
- [ ] RTL support (Arabic)
- [ ] Dark/Light mode
- [ ] **PWA: Manifest, Service Worker, Offline**
- [ ] IndexedDB drafts + sync
- [ ] Install prompt, update notification

### Phase 10: NVIDIA AI & Voice Assistant (Week 11-12)
**Duration:** 7 days  
**Target:** Week 11-12 (Feb 17-28)  
**Tasks:**
- [ ] Nemotron provider abstraction
- [ ] Structured extraction (purchase, expense, sale, query)
- [ ] Voice pipeline: Audio → STT → Intent → Extract → Confirm → Execute
- [ ] French, Arabic, mixed language support
- [ ] Confirmation UI with manual correction
- [ ] Quota management per workspace

### Phase 11: OCR Document Intelligence (Week 13)
**Duration:** 5 days  
**Target:** Week 13 (Mar 3-7)  
**Tasks:**
- [ ] OCR provider abstraction
- [ ] Invoice/receipt/label extraction
- [ ] Verification UI
- [ ] Duplicate detection

### Phase 12: Subscriptions & Payments (Week 14)
**Duration:** 5 days  
**Target:** Week 14 (Mar 10-14)  
**Tasks:**
- [ ] 4-tier plans (Free, Starter, Pro, Business)
- [ ] Usage tracking & enforcement
- [ ] Upgrade/downgrade with proration
- [ ] Manual payment workflow (bank transfer + proof)
- [ ] Admin validation queue
- [ ] Payment provider interface (CIB/Edahabia ready)

### Phase 13: Security, Performance, Testing (Week 15)
**Duration:** 5 days  
**Target:** Week 15 (Mar 17-21)  
**Tasks:**
- [ ] Security hardening (headers, rate limits, uploads)
- [ ] Performance optimization (indexes, caching, queues)
- [ ] Load testing (k6)
- [ ] Penetration testing (OWASP ZAP)
- [ ] Full test suite execution

### Phase 14: Staging & Production Deploy (Week 16)
**Duration:** 3 days  
**Target:** Week 16 (Mar 24-26)  
**Tasks:**
- [ ] Staging environment
- [ ] SSL, monitoring, backups
- [ ] Production deployment
- [ ] Go-live checklist
- [ ] Disaster recovery tested

---

## Key Milestones

| Milestone | Target Week | Criteria |
|-----------|-------------|----------|
| M1: Foundation Ready | 2 | Auth, workspaces, isolation tests pass |
| M2: Core Business | 4 | Trips, suppliers, products, purchases working |
| M3: Financial Engine | 6 | All calculations verified |
| M4: Complete Operations | 8 | Inventory + Sales functional |
| M5: Intelligence | 13 | AI + Voice + OCR integrated |
| M6: SaaS Ready | 14 | Subscriptions + Payments working |
| M7: Production Ready | 16 | Security, performance, deploy validated |

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| PHP/Composer not installed | Using Docker-only PHP (Laravel Sail pattern) |
| AI API unavailable | Fallback to manual entry; queue for retry |
| Darija STT accuracy low | Make voice optional; test with real recordings |
| Financial calc bugs | 100+ automated test cases; decimal library |
| Tenant isolation bypass | Automated tests; code review; RLS |
| Mobile performance | PWA caching; lazy loading; optimize for 3G |

---

## Resource Requirements

| Resource | Specification |
|----------|---------------|
| **Developer** | 1 (full-stack, all roles) |
| **PHP** | 8.3+ (via Docker) |
| **Node.js** | 20+ (via Docker) |
| **Database** | PostgreSQL 16+ (Docker) |
| **Cache/Queue** | Redis 7+ (Docker) |
| **AI API** | NVIDIA Nemotron (API key needed) |
| **STT API** | Whisper or similar (for voice) |
| **OCR** | Tesseract (local) or cloud API |
| **Storage** | S3-compatible (MinIO for dev) |
| **Monitoring** | Prometheus + Grafana (prod) |

---

**Next Review:** Start of Phase 3  
**Document Owner:** Principal Architect