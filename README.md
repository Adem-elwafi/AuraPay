# SmartWallet (Vaultis): an offline-first personal wallet

[![CI](https://github.com/Adem-elwafi/smart-wallet/actions/workflows/ci.yml/badge.svg)](https://github.com/Adem-elwafi/smart-wallet/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Spring Boot 4](https://img.shields.io/badge/Spring%20Boot-4%20%2F%20Java%2021-6db33f?logo=springboot&logoColor=white)

SmartWallet is an installable PWA for tracking money when the network is unreliable. Expenses and deposits can be recorded offline, kept in IndexedDB, and synchronised once the connection returns, with an idempotency key so a retry is not booked twice.

It is built for the **Tunisian dinar (TND)**, which has three decimals (1 DT = 1,000 *millimes*), and speaks French, English and Arabic. *En bref : un portefeuille personnel offline-first, pensé pour le dinar tunisien.*

## 1-Click Live Demo and Offline Simulator

No account, database or backend is needed:

```bash
cd smart-wallet-ui
npm ci
npm run dev
```

**Demo:** open <http://localhost:5173/dashboard?demo=true>, or click the demo button on the home or login page. It loads sample data stored only in your browser.

**Offline Simulator:** toggle it from the command palette (`Ctrl+K` / `⌘K`), the Sync Center drawer or Settings. It switches the app's sync status to offline and pauses the sync engine. It does not block network requests, so to watch a new expense being queued, sign in to a local or cloud account and go offline in your browser's DevTools. Demo entries are never queued.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser: React 19 PWA"]
        UI["UI and contexts"]
        SVC["Services"]
        DB[("Dexie IndexedDB<br/>ledger + outbox")]
        SYNC["syncEngine<br/>(outbox worker)"]
        UI --> SVC
        SVC --> DB
        DB --> SYNC
    end

    subgraph Supabase["Supabase"]
        RPC["Atomic ledger RPCs<br/>(SECURITY DEFINER)"]
        PG[("Postgres with RLS")]
        RPC --> PG
    end

    subgraph Spring["Optional: Spring Boot 4 (Java 21)"]
        API["REST API + JWT"]
        WS["STOMP / SockJS"]
        SQL[("MySQL")]
        API --> SQL
        API --> WS
    end

    SVC -->|"online writes"| RPC
    SYNC -->|"queued writes"| RPC
    SVC -->|"without a Supabase session"| API
    WS -->|"wallet updates"| UI
```

The app runs in one of several modes: **demo** and **local account** (IndexedDB only), **Supabase cloud**, or the **Spring Boot API**.

## Key engineering highlights

**Millime-exact money.** [`src/lib/money.ts`](smart-wallet-ui/src/lib/money.ts) adds and subtracts in integer minor units, so floating-point drift such as `0.1 + 0.2` does not reach stored balances or analytics. It also parses localised input, including Arabic digits. The databases use fixed-point types (`NUMERIC(15,3)`, `BigDecimal`).

**Offline outbox with idempotent replay.** Each queued write carries a `clientUuid`. The [sync engine](smart-wallet-ui/src/services/syncEngine.ts) sends it in order, keeps each account's queue separate on shared devices, and stops after five failed attempts until you retry or discard it. P2P transfers are deliberately never queued: they need the server.

**Ordered pessimistic locks.** [`WalletService`](smart-wallet-api/src/main/java/com/smartwallet/service/WalletService.java) locks both wallets of a transfer in ascending ID order, so two opposite transfers cannot deadlock each other.

**Postgres RLS and ledger RPCs.** In [`supabase_schema.sql`](supabase_schema.sql), clients can read only their own wallets and transactions and cannot update a balance or write a ledger row directly. `record_transaction_rpc`, `transfer_funds_rpc` and `undo_transaction_rpc` run as `SECURITY DEFINER` functions that lock, update and record in one database transaction.

**Trilingual with RTL.** French, English and Arabic, with `dir="rtl"` applied to the document for Arabic.

**Command palette and Sync Center.** `Ctrl+K` / `⌘K` searches transactions and runs quick actions. The drawer lists pending and failed writes with retry and discard.

## Quick start

Requirements: Node.js 22.22.2+ (or 24.15+). The backend also needs JDK 21 and MySQL.

**Frontend only:** the three commands above.

**Supabase cloud sync:** run [`supabase_schema.sql`](supabase_schema.sql) in your project's SQL editor, then create `smart-wallet-ui/.env`:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key
```

**Spring Boot backend:** it listens on port 8081, and the Vite dev server proxies `/api` and `/ws` to it. Set `DB_USERNAME`, `DB_PASSWORD` and `JWT_SECRET` (the built-in secret is public and for local use only).

```bash
cd smart-wallet-api
./mvnw spring-boot:run
```

On Windows, `start.bat` launches MySQL, the API and the UI together, and `stop.bat` stops them.

## Tests and CI

```bash
cd smart-wallet-ui
npm run test     # Vitest, React Testing Library, fake-indexeddb
npm run lint
npm run build

cd ../smart-wallet-api
./mvnw test      # JUnit; JAVA_HOME must point to JDK 21
```

Frontend tests need no network or Supabase account. They cover money arithmetic and parsing, local authentication, offline operations, the sync queue, analytics, and the main interactive components. Backend tests cover wallet operations, analytics and WebSocket authentication; the full application-context test needs MySQL and runs only with `RUN_INTEGRATION_TESTS=true`.

[GitHub Actions](.github/workflows/ci.yml) runs both suites, plus frontend lint and build, on pushes to `main` / `master` and on pull requests targeting them.

## Documentation

The detailed documents are written in French.

| Document | Contents |
| :--- | :--- |
| [Architecture](docs/ARCHITECTURE.md) | System design, offline sync, conflict handling |
| [Database](docs/DATABASE.md) | Relational model, Dexie schema, RLS |
| [API specification](docs/API_SPECIFICATION.md) | REST and STOMP endpoints |
| [Deployment](docs/DEPLOYMENT.md) | Local, Supabase, Docker, PWA installation |
| [Developer guide](docs/DEVELOPER_GUIDE.md) | Conventions and extension recipes |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Edge-case matrix and release checklist |
| [Archive](docs/archive/) | Past audit and fix reports |
