// Shapes of the API's JSON responses. Money is an exact decimal string ("1234.50"),
// dates are Gregorian "YYYY-MM-DD".

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MemberRef {
  id: string;
  memberNo: number;
  fullName: string;
  fullNameNe: string | null;
}

export interface MemberListItem extends MemberRef {
  phone: string;
  address: string;
  status: "ACTIVE" | "INACTIVE";
  joinedOn: string;
  savingsBalance: string;
  loanOutstanding: string;
}

export interface Nominee {
  id?: string;
  fullName: string;
  relation: string;
  phone?: string | null;
}

export interface MemberDetail extends MemberRef {
  gender: "FEMALE" | "MALE" | "OTHER";
  dateOfBirth: string;
  phone: string;
  address: string;
  citizenshipNo: string;
  panNo: string | null;
  joinedOn: string;
  status: "ACTIVE" | "INACTIVE";
  nominees: Nominee[];
  savingsAccounts: Array<{
    id: string;
    accountNo: number;
    balance: string;
    interestRate: string;
    openedOn: string;
  }>;
  loans: Array<{
    id: string;
    loanNo: number;
    principal: string;
    principalOutstanding: string;
    status: "ACTIVE" | "CLOSED";
    method: "FLAT" | "DECLINING";
    disbursedOn: string;
  }>;
}

export interface SavingsListItem {
  id: string;
  accountNo: number;
  member: MemberRef;
  balance: string;
  interestRate: string;
  openedOn: string;
}

export interface SavingsTransaction {
  id: string;
  type: "DEPOSIT" | "WITHDRAWAL" | "INTEREST";
  amount: string;
  date: string;
  note: string | null;
  balanceAfter: string;
  journalEntryNo: number;
  createdBy: string;
}

export interface SavingsAccountDetail {
  id: string;
  accountNo: number;
  member: MemberRef & { status: "ACTIVE" | "INACTIVE" };
  balance: string;
  interestRate: string;
  openedOn: string;
  transactions: SavingsTransaction[];
}

export interface InterestItem {
  accountId: string;
  accountNo: number;
  memberNo: number;
  memberName: string;
  memberNameNe: string | null;
  interestRate: string;
  gross: string;
  tds: string;
  net: string;
}

export interface InterestResult {
  from: string;
  to: string;
  tdsRate: string;
  accountsCount: number;
  grossTotal: string;
  tdsTotal: string;
  netTotal: string;
  items: InterestItem[];
  posted: boolean;
  runId?: string;
  journalEntryNo?: number;
}

export interface InterestRun {
  id: string;
  from: string;
  to: string;
  tdsRate: string;
  accountsCount: number;
  grossTotal: string;
  tdsTotal: string;
  netTotal: string;
  journalEntryNo: number;
  postedBy: string;
  postedAt: string;
}

export interface ScheduleRow {
  number: number;
  dueDate: string;
  principalDue: string;
  interestDue: string;
  totalDue: string;
}

export interface LoanPreview {
  totalPrincipal: string;
  totalInterest: string;
  totalPayable: string;
  installments: ScheduleRow[];
}

export interface LoanListItem {
  id: string;
  loanNo: number;
  member: MemberRef;
  principal: string;
  principalOutstanding: string;
  interestRate: string;
  termMonths: number;
  method: "FLAT" | "DECLINING";
  status: "ACTIVE" | "CLOSED";
  disbursedOn: string;
  overdueAmount: string;
  daysOverdue: number;
}

export type InstallmentStatus = "PAID" | "PARTIAL" | "OVERDUE" | "UPCOMING";

export interface LoanDetail {
  id: string;
  loanNo: number;
  member: MemberRef;
  principal: string;
  interestRate: string;
  termMonths: number;
  method: "FLAT" | "DECLINING";
  purpose: string | null;
  disbursedOn: string;
  status: "ACTIVE" | "CLOSED";
  closedOn: string | null;
  principalOutstanding: string;
  totalInterest: string;
  totalPayable: string;
  outstandingTotal: string;
  overdueAmount: string;
  overdueCount: number;
  daysOverdue: number;
  nextDue: { number: number; dueDate: string; amount: string } | null;
  installments: Array<
    ScheduleRow & {
      principalPaid: string;
      interestPaid: string;
      balance: string;
      status: InstallmentStatus;
    }
  >;
  payments: Array<{
    id: string;
    date: string;
    amount: string;
    principalPaid: string;
    interestPaid: string;
    journalEntryNo: number;
    receivedBy: string;
  }>;
}

export interface LedgerAccount {
  id: string;
  code: string;
  name: string;
  nameNe: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
}

export interface JournalEntry {
  id: string;
  entryNo: number;
  date: string;
  description: string;
  source: "MANUAL" | "SAVINGS" | "LOAN" | "INTEREST";
  createdBy: string;
  totalAmount: string;
  lines: Array<{
    accountCode: string;
    accountName: string;
    accountNameNe: string;
    debit: string;
    credit: string;
  }>;
}

export interface TrialBalance {
  asOf: string;
  accounts: Array<{
    code: string;
    name: string;
    nameNe: string;
    type: LedgerAccount["type"];
    debitBalance: string;
    creditBalance: string;
  }>;
  totalDebit: string;
  totalCredit: string;
  balanced: boolean;
  summary: {
    assets: string;
    liabilities: string;
    equity: string;
    income: string;
    expenses: string;
    surplus: string;
  };
}

export interface DailyCollection {
  date: string;
  totals: {
    deposits: string;
    withdrawals: string;
    loanPrincipal: string;
    loanInterest: string;
    loanRepayments: string;
    netCash: string;
  };
  savings: Array<{
    id: string;
    type: "DEPOSIT" | "WITHDRAWAL";
    amount: string;
    accountNo: number;
    member: MemberRef;
    receivedBy: string;
  }>;
  repayments: Array<{
    id: string;
    amount: string;
    principalPaid: string;
    interestPaid: string;
    loanNo: number;
    member: MemberRef;
    receivedBy: string;
  }>;
}

export interface LoanAging {
  asOf: string;
  totalOverdue: string;
  buckets: Array<{ bucket: string; loans: number; amount: string }>;
  items: Array<{
    loanId: string;
    loanNo: number;
    member: MemberRef & { phone: string };
    principalOutstanding: string;
    overdueAmount: string;
    overdueInstallments: number;
    oldestDueDate: string;
    daysOverdue: number;
    bucket: string;
  }>;
}

export interface MemberStatement {
  generatedOn: string;
  member: {
    id: string;
    memberNo: number;
    fullName: string;
    fullNameNe: string | null;
    phone: string;
    address: string;
    citizenshipNo: string;
    joinedOn: string;
    status: string;
    nominees: Array<{ fullName: string; relation: string }>;
  };
  savingsAccounts: Array<{
    accountNo: number;
    balance: string;
    transactions: Array<{
      date: string;
      type: string;
      amount: string;
      balanceAfter: string;
      note: string | null;
    }>;
  }>;
  loans: Array<{
    loanNo: number;
    status: string;
    principal: string;
    principalOutstanding: string;
    disbursedOn: string;
    overdueAmount: string;
    payments: Array<{ date: string; amount: string; principalPaid: string; interestPaid: string }>;
  }>;
}

export interface DashboardSummary {
  asOf: string;
  activeMembers: number;
  savingsAccounts: number;
  totalSavings: string;
  activeLoans: number;
  loansOutstanding: string;
  overdueLoans: number;
  overdueAmount: string;
  todayDeposits: string;
  todayRepayments: string;
  recentEntries: Array<{
    id: string;
    entryNo: number;
    date: string;
    description: string;
    source: string;
    amount: string;
  }>;
}
