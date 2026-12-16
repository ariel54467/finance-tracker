<p align="center">
  <img src="public/pwa-192.png" width="76" height="76" alt="">
</p>

<h1 align="center">FinanceTracker</h1>

<p align="center">
  Track spending across currencies and see how much you can spend each day after bills, repayments, and savings.
</p>

<p align="center">
  <a href="https://financetracker-56832.web.app/"><strong>Open FinanceTracker</strong></a> ·
  <a href="#preview-with-sample-data">Preview with sample data</a> ·
  <a href="#install-on-your-phone">Install on your phone</a> ·
  <a href="#run-locally">Run locally</a>
</p>

## What can I spend this month?

The **Safe to spend** card on Home starts with your balance, adds income due this month, and subtracts upcoming bills, planned debt payments, earmarked funds, and the amount still needed for your savings target. Your remaining monthly budget sets the upper limit.

For example, if you have $900 in the bank, $300 in bills due, and $100 left to save, you have $500 available. If your budget has only $240 left and there are 12 days to go, Home shows **$20 a day**.

## How the dashboard gets that number

| Step | Implementation |
| --- | --- |
| Read the ledger | [DataContext.jsx](src/context/DataContext.jsx) subscribes to the signed-in user’s Firestore records and shares them across React views. |
| Derive balances | [finance.js](src/utils/finance.js) tracks account movements separately from spending. Lending someone $50 reduces your balance without adding $50 to monthly expenses. |
| Calculate the daily amount | [`safeToSpend`](src/utils/coach.js) takes the lower of available funds and the remaining budget, then divides any positive remainder by the days left, including today. |

**Try it without a Firebase account.** After [installing dependencies](#run-locally), run `node verify.local.mjs` to view the dashboard and mobile layouts with [in-memory sample records](verify.local.mjs). The calculations run in the browser with AI turned off.

## Features

- **Accounts and currencies.** Track cash, bank accounts, and e-wallets. Transfer money between accounts or record both sides of a currency exchange. Combined balances use your latest recorded exchange rate for each pair, unless you set a rate in Settings.
- **Transactions and history.** Log income and expenses, repeat frequent entries, or scan a receipt with optional AI. Search, edit, and filter transactions by date, account, category, and type.
- **Budgets and bills.** Set monthly limits by currency and category. Home warns you at 80% of your monthly budget and asks you to confirm scheduled bills and income before adding them to the ledger.
- **Savings and debts.** Set goals with deadlines, reserve money for a specific purpose, and track what you owe or have lent. See estimated payoff dates and how much to set aside each month.
- **Insights and Coach.** Explore spending by category, compare income with expenses, and see a six-month cash flow forecast. The app calculates these figures in your browser, even with AI turned off.

## Install on your phone

<a href="https://financetracker-56832.web.app/"><img align="right" src="public/phone-qr.png" width="148" height="148" alt="Scan to open FinanceTracker on your phone"></a>

[Open FinanceTracker](https://financetracker-56832.web.app/) on your phone or scan the QR code. You can also find the code under **Get the phone app** on the desktop sign-in screen and in Settings.

- **iPhone or iPad** — In Safari, tap **Share → Add to Home Screen**. Enable **Open as Web App** if shown, then tap **Add**.
- **Android** — Tap **Install app** or open Chrome’s menu, choose **Install and create shortcut** or **Add to Home screen**, then tap **Install**.

Open **Finance** from your home screen and sign in with the same email or Google account. Connect for the first load. After that, you can work with cached records offline. Pending changes sync when you reconnect.

<br clear="right">

## Run locally

FinanceTracker uses React, React Router, Recharts, Vite, and Firebase. Use npm with Node.js 22 (22.13 or later) or Node.js 24. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.

```sh
git clone https://github.com/ariel54467/finance-tracker.git
cd finance-tracker
npm ci
```

### Preview with sample data

```sh
node verify.local.mjs
```

Open [the dashboard](http://127.0.0.1:5234/) or [the mobile layouts](http://127.0.0.1:5234/small). This preview uses in-memory examples and needs no Firebase account. It’s for inspecting the interface only. Sign-in and saving records require the setup below.

### Connect your own Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and register a web app.
2. In **Authentication**, enable **Email/Password** and **Google**. For local Google sign-in, check that `localhost` appears under **Authorized domains**.
3. Create the default Cloud Firestore database. In **Firestore Database → Rules**, publish the contents of [`firestore.rules`](firestore.rules) to your project. These rules limit each signed-in user to their own `users/{uid}` subtree.
4. Copy [`.env.example`](.env.example) to `.env.local` and fill in all six `VITE_FIREBASE_*` values from the web app configuration in **Project settings**. Keep `.env.local` out of Git.
5. Run `npm run dev` and open the local URL printed by Vite. Restart the server after changing `.env.local`.

On first sign-in, FinanceTracker creates Cash and Bank accounts in the currency suggested by your browser locale, along with starter categories. You can change these in **Settings**.

### Development commands

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Rerun tests as files change |
| `npm run lint` | Check the code with ESLint |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Serve the production build locally to check the installable app |

## Data and privacy

**Export and reset.** Sync every device and go online before using **Settings → Data & reset**. **Download JSON** exports all currencies and preferences. There is no in-app import. Typing `RESET` and confirming permanently clears records and preferences across all currencies. Your sign-in remains, and the app recreates starter categories and empty Cash and Bank accounts in the selected currency.

**Optional AI.** When you send a chat message, Firebase AI Logic sends Gemini your question and a financial summary that can include recent transactions, names of people linked to debts, and upcoming bills. Transaction notes stay out of the summary unless you opt in. Scanning a receipt sends a resized image, expense categories, and currency options to Gemini. Review the draft before saving.

<details>
<summary><strong>How the ledger and calculations work</strong></summary>

[DataContext](src/context/DataContext.jsx) subscribes to accounts, categories, transactions, debts, recurring entries, funds, goals, and `settings/preferences` under `users/{uid}`. Home and History share the full ledger. History shows 50 matches at a time and calculates totals across all matches.

[finance.js](src/utils/finance.js) derives balances from transactions. Debt and earmarked fund movements change account balances but stay out of ordinary income and expense totals. For example, lending a friend $50 reduces your cash balance by $50 and leaves your spending budget unchanged. The opening transaction carries `debtId` and `debtOpening: true` so the principal counts only once.

[coach.js](src/utils/coach.js) calculates spending estimates, debt plans, savings progress, and forecasts. [ai.js](src/lib/ai.js) instructs Gemini to quote the precomputed figures when answering questions.

</details>

## Deploy to Firebase

> **Check the target project first.** [`.firebaserc`](.firebaserc) defaults to `financetracker-56832`. Changing `.env.local` changes the app’s connection, but the Firebase CLI uses its own project selection. For a fork, replace the default project ID with yours before running any commands below. Update the [install link](src/components/InstallApp.jsx) and [phone QR code](public/phone-qr.png) to point to your site too.

The Firebase CLI is included in the development dependencies. Run `npm run fb:login` once, then choose the command for your deployment.

| Command | What it publishes |
| --- | --- |
| `npm run deploy:preview` | A build on a temporary Hosting preview channel |
| `npm run deploy` | A production build on Firebase Hosting |
| `npm run deploy:rules` | Firestore rules only, replacing the live rules |
| `npm run deploy:all` | Hosting, Firestore rules, and indexes configured in [`firebase.json`](firebase.json) |

### Enable AI chat and receipt scanning

1. With the same Google account you used for the CLI, review the [Generative Language API terms](https://console.cloud.google.com/terms/generative-language-api) for your project. If setup reports `TOS_REQUIRED`, that account needs to accept the terms before you can continue.
2. Run `npm run fb:ai` to configure Firebase AI Logic with the Gemini Developer API. Before public deployment, configure [Firebase App Check](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) to help protect your AI quota.
3. In FinanceTracker, choose **Coach → Turn on AI chat**. This also enables **Scan a receipt** when adding an expense.
