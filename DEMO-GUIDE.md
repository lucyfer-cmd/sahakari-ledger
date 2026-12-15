# Sahakari Ledger: setup and demonstration guide

## 1. One-time setup

From the project root (`sahakari-ledger`), in PowerShell:

```powershell
# 1. Remove old copies of the folders this update replaces
Remove-Item -Recurse -Force apps\api\src, apps\api\prisma\migrations, apps\web\src -ErrorAction SilentlyContinue

# 2. Unpack the update over the project (adjust the path if needed)
Expand-Archive -Path "$HOME\Downloads\sahakari-complete.zip" -DestinationPath . -Force

# 3. Update the package.json scripts, then install what is new
node scripts/update-package-json.mjs
npm install -w apps/web @tanstack/react-query
npm install -E -w apps/web nepali-date-converter@3.4.2
npm install
```

Make sure `apps/api/.env` exists and has `DATABASE_URL` and `JWT_SECRET` (see `apps/api/.env.example`).

## 2. Create the database and demo data

```powershell
npm run demo:setup
```

This **deletes everything in the development database**, creates the tables, the chart of accounts, an
administrator from your `.env`, and realistic sample data: 12 members, savings accounts with a posted
interest period, 7 loans (two of them overdue), repayments and ledger entries.

## 3. Start it

```powershell
npm run demo:start
```

Open **http://localhost:4000**. One process serves both the web app and the API.

| Sign in as    | Email                  | Password        | Can do                                          |
| ------------- | ---------------------- | --------------- | ----------------------------------------------- |
| Administrator | `admin@demo.coop`      | `Demo@12345678` | everything                                      |
| Accountant    | `accountant@demo.coop` | `Demo@12345678` | everything                                      |
| Collector     | `collector@demo.coop`  | `Demo@12345678` | register members, take deposits and instalments |

(Your own administrator from `.env` also works.)

If you change the code, rebuild first: `npm run build`.

## 4. A ten-minute walkthrough

1. **Sign in as the accountant.** Point out the English / नेपाली switch, and that every date is Bikram Sambat.
2. **Dashboard:** members, savings, loans outstanding, the overdue amount, today's collections, recent ledger entries.
3. **Members:** search by name, open a profile (nominees, savings, loans). **Register member** and type the
   birth date in BS; the Gregorian date is shown under the field.
4. **Savings:** open an account, deposit, withdraw, then try to withdraw more than the balance (refused with the balance shown).
5. **Interest and TDS:** _Savings > Interest & TDS_. **Preview** shows gross interest, TDS and net for every
   account. **Post** it, then try the same period again (refused). The period is now locked against back-dated entries.
6. **Loans:** _New loan_. Change between **declining balance** and **flat rate** and watch the schedule change
   (due dates fall on the same BS day each month). Disburse it, then **collect an instalment**: payments clear
   the oldest instalment, interest first.
7. **Ledger:** every action above produced a balanced double entry. Expand one. Try a manual entry that does
   not balance (it cannot be saved). Ledger rows can never be edited or deleted, even directly in the database.
8. **Reports:** trial balance (always balanced), daily collection, overdue loans by age, member statement. Use **Print**.
9. **Roles:** sign in as the collector. There is no Ledger or Reports menu, there is no Withdraw form, and the
   server refuses those actions even if someone calls the API directly.
10. **Switch to नेपाली:** amounts become `रू १२,३४,५६७.८९`, with lakh/crore grouping and Nepali numerals.

## 5. Talking points on quality

- Money is stored as whole paisa (never floating point). Totals reconcile exactly.
- The database itself rejects an unbalanced entry, an edited or deleted ledger row, and a negative savings balance.
- Simultaneous withdrawals cannot overdraw an account (row locking).
- Automated tests: API (unit tests plus tests against a real PostgreSQL, including a random-activity test that
  checks cash, savings, loans, interest and TDS all reconcile) and the web app (screens, BS to AD date
  conversion, Nepali and English text, role-based menus).

## 6. Honest limits (say these before your supervisor asks)

- The Bikram Sambat table covers BS 2000 to 2090 (until April 2034 AD), so loans must end before then. It is a
  community dataset: spot-check important dates against the official calendar.
- The TDS rate defaults to 5% (`TDS_RATE_BP` in `.env`) and interest is the yearly rate on each day's closing
  balance over a 365-day year. Confirm both with your cooperative's accountant.
- Not built yet: a staff-management screen (staff are created by the seed scripts), a member self-service portal,
  fixed and recurring deposit products, late-payment penalties, fiscal-year closing, and a visible audit log
  screen. Reports are printed from the browser.
- The Nepali wording was written by an AI assistant: ask a native speaker to review it.
- Back up the database and put the app behind HTTPS before real use.

## 7. Troubleshooting

- **`Invalid environment configuration`**: `apps/api/.env` is missing `DATABASE_URL` or `JWT_SECRET`.
- **`password authentication failed` / `ECONNREFUSED`**: check the PostgreSQL service is running and the password in `DATABASE_URL`.
- **Sign-in says "Too many attempts"**: restart the server (or wait 15 minutes).
- **Page is blank or old**: run `npm run build`, restart `npm run demo:start`, then hard-refresh (Ctrl+F5).
- **Windows blocks a file** ("Application Control policy"): this was Smart App Control; the demo build avoids bundlers, so
  `demo:setup` and `demo:start` only need Node and PostgreSQL.
