
# FinanceTracker

A personal finance tracker for managing money across **two currencies** — Indonesian Rupiah (IDR) and New Taiwan Dollar (NTD) — built with React + Vite and Firebase (Auth + Firestore).

## Features

- **Auth** — email/password sign-up & sign-in, plus Google sign-in.
- **Home** — total balance, income & expense for the selected period (Day / Week / Month / Year) and an Income-vs-Expense chart. A currency toggle (IDR / NTD) switches the whole view.
- **Add** — four transaction types:
  - **Income** / **Expense** — pick an account + a custom category.
  - **Transfer** — move money between two same-currency accounts (e.g. cash ↔ bank).
  - **Exchange** — convert between currencies (IDR ↔ NTD); records both amounts and derives the rate.
- **Budget & alerts** — set a monthly spending limit per currency; Home shows a budget progress bar and warns when you near (≥80%) or exceed it.
- **Savings goal** — set a monthly savings target per currency and track progress toward it.
- **Smart tips** — Home analyzes your data for actionable advice: overspend/pace warnings, your biggest expense category, month-over-month trend, and how much more to save to hit your goal.
- **Insights** — expense-by-category donut, balance-over-time area chart, income-vs-expense bars, net saved & savings rate.
- **Settings** — fully customizable **accounts** (name, currency, type, color) and **categories** (name, kind, icon, color), monthly budget & savings goals, plus logout.
- Soft blue UI, mobile-first with a bottom tab bar.

## Run Locally

PowerShell may block `npm.ps1` on some Windows setups. If `npm` fails, use `npm.cmd`.

```powershell
npm.cmd install
npm.cmd run dev
```

## Firebase Setup

1. In the [Firebase Console](https://console.firebase.google.com), create a project.
2. **Authentication → Sign-in method**: enable **Email/Password** and **Google**.
3. **Firestore Database**: create a database (production mode is fine — see rules below).
4. **Project settings → Your apps**: register a **Web app** and copy the config values.
5. Copy `.env.example` to `.env.local` and fill in the values:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

6. Restart the dev server after editing `.env.local`.

> Until these are filled in, the login screen shows a configuration notice and auth is disabled.

### Firestore security rules

Each user only reads/writes their own data. Paste into **Firestore → Rules**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## Data model (Firestore)

All data lives under `users/{uid}/…`:

- `accounts/{id}` — `{ name, currency: "IDR"|"NTD", type, color, createdAt }`
- `categories/{id}` — `{ name, kind: "income"|"expense", color, emoji, createdAt }`
- `transactions/{id}`:
  - income/expense — `{ type, amount, currency, accountId, categoryId, note, date }`
  - transfer — `{ type:"transfer", amount, currency, fromAccountId, toAccountId, note, date }`
  - exchange — `{ type:"exchange", fromAccountId, fromCurrency, fromAmount, toAccountId, toCurrency, toAmount, rate, note, date }`
- `settings/preferences` — `{ budgets: { IDR, NTD }, savingsTargets: { IDR, NTD } }` (monthly budget & savings goal per currency)

Account balances are computed client-side from transactions. On first login, a starter set of accounts and categories is seeded automatically.

## Project structure

```
src/
  lib/firebase.js          Firebase init (auth, db, googleProvider)
  context/                 AuthContext, DataContext (live subscriptions + CRUD)
  utils/                   currency, dates, finance (balances/summaries), constants
  components/              TabBar, CurrencyToggle, PeriodSelector, TransactionList, ProtectedRoute
  pages/                   Login, Home, AddTransaction, Insights, Settings
```

## Scripts

```powershell
npm.cmd run dev      # start dev server
npm.cmd run build    # production build
npm.cmd run lint     # eslint
npm.cmd run preview  # preview the production build
```
