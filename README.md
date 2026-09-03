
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
- **Debts** — informal debts with friends and family, both directions. Outstanding balances are derived from the ledger; the app works out a payoff order and tells you when each clears.
- **Recurring bills & income** — rent, subscriptions, salary. Forecast-only by default: when one comes due, Home asks you to confirm it rather than writing it silently.
- **Safe to spend** — what's genuinely free this month once bills, debt and your savings goal are set aside, and what that is per day.
- **Coach** — your plan worked out from your own numbers, plus an optional AI chat for questions in your own words.
- **Smart tips** — overspend and pace warnings, your biggest expense category, month-over-month trend, overdue debts, categories drifting above their own norm, and a concrete payoff plan.
- **Insights** — expense-by-category donut, six-month cash-flow forecast, balance-over-time, income-vs-expense bars, net saved & savings rate.
- **History** — the full ledger with search and filters by type, account, category and date. Transactions can be edited.
- **Settings** — customizable **accounts** and **categories**, recurring bills, monthly budget, savings goals and per-category caps.
- Soft blue UI, mobile-first with a bottom tab bar.

## How the advice works

Every figure is computed in plain JavaScript by the coach engine in
`src/utils/coach.js` — payoff dates, safe-to-spend, the forecast, anomaly
detection. It is pure, offline, and covered by tests.

The AI never does arithmetic. It receives a snapshot in which every money figure
is already calculated and preformatted, and its system instruction tells it to
quote those strings verbatim and to say "I don't have that" rather than estimate.
Advice built on an LLM's mental arithmetic about someone's debt is a liability,
so the split is deliberate: **the engine decides the numbers, the AI only chooses
which of them to say.** With AI off, unconfigured or rate-limited, the Coach page
still shows the complete plan.

### Debt repayments and the ledger

A repayment is a real transaction tagged with a `debtId`. Balances count it —
the cash genuinely moves — but income and expense statistics do not. Borrowing
from a friend is not income, and counting it would inflate your savings rate and
mislead the budget. Debt movement is reported on its own, and the coach treats
planned repayment as a commitment alongside bills.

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
  - a repayment carries an extra `debtId` linking it to a debt
- `debts/{id}` — `{ person, direction: "owe"|"owed", principal, currency, dueDate, note, color, settledAt }`
  (informal debts only — no interest, no minimum payment). Outstanding is derived from linked transactions.
- `recurring/{id}` — `{ name, kind, amount, currency, accountId, categoryId, frequency: "weekly"|"monthly"|"yearly", dayOfMonth|weekday, startDate, endDate, active, lastPostedAt }`
- `settings/preferences` — `{ budgets, savingsTargets, categoryBudgets, aiEnabled, aiIncludeNotes }`

Account balances are computed client-side from transactions. On first login, a starter set of accounts and categories is seeded automatically.

## Project structure

```
src/
  lib/firebase.js          Firebase init (auth, db, googleProvider)
  lib/ai.js                Firebase AI Logic (Gemini) — chat, guardrails, error text
  context/                 AuthContext, DataContext (live subscriptions + CRUD)
  utils/                   currency, dates, finance (balances), advice (reactive tips),
                           coach (debt/forecast/safe-to-spend engine), constants
  components/              TabBar, CurrencyToggle, PeriodSelector, TransactionList,
                           ProgressRing, ProtectedRoute
  pages/                   Login, Home, AddTransaction, Insights, Debts, History,
                           Coach, Settings
```

## Scripts

```powershell
npm.cmd run dev      # start dev server
npm.cmd run build    # production build
npm.cmd run lint     # eslint
npm.cmd run preview  # preview the production build
npm.cmd test         # run the money-math tests
```

## Deploy

```powershell
npm.cmd run deploy           # build + deploy the site
npm.cmd run deploy:preview   # build + deploy to a temporary preview URL
npm.cmd run deploy:rules     # push firestore.rules only
npm.cmd run deploy:all       # site + Firestore rules together
```

`firebase-tools` is a devDependency, so these need no global install and no `npx`.
Sign in once with `npm.cmd run fb:login`.

`deploy` is deliberately hosting-only. Use `deploy:all` when you actually intend
to push `firestore.rules` — it overwrites whatever rules are live.

## AI chat setup (optional)

The Coach page works fully without this — the setup below only adds the chat box.

1. Accept Google's [Generative Language API terms](https://console.cloud.google.com/terms/generative-language-api?project=financetracker-56832)
   in a browser, signed in as **the same Google account the Firebase CLI uses**
   (check with `npm.cmd exec -- firebase login:list`). Step 2 fails with
   `TOS_REQUIRED` until this is done, and accepting it on a different account
   fails in exactly the same way.

2. Provision Firebase AI Logic once (this enables the Gemini Developer API):

```powershell
npm.cmd run fb:ai
```

Without it the SDK returns `PERMISSION_DENIED`.

3. Open **Coach** in the app and press **Turn on AI chat**.

The model is `gemini-3.7-flash` (free tier, no billing required), set in
`src/lib/ai.js`. Transaction notes are withheld by default; there is a toggle on
the Coach page to include them.

> **Before deploying publicly, set up [App Check](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider).**
> Your Firebase config ships in the public JS bundle. Without App Check anyone can
> extract it and spend your Gemini quota. Firebase documents App Check as a
> requirement for using AI Logic safely.


