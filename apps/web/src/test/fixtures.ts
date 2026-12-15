import type { AuthUser } from "../auth/types";

export const COLLECTOR: AuthUser = {
  id: "u2",
  email: "collector@coop.test",
  fullName: "Kiran Collector",
  role: "COLLECTOR",
};
export const ACCOUNTANT: AuthUser = {
  id: "u3",
  email: "accountant@coop.test",
  fullName: "Anita Accountant",
  role: "ACCOUNTANT",
};

export const EMPTY_PAGE = { items: [], total: 0, page: 1, pageSize: 20 };

export const MEMBER_REF = {
  id: "m1",
  memberNo: 7,
  fullName: "Sita Kumari Sharma",
  fullNameNe: "सीता कुमारी शर्मा",
};

export const MEMBER_ITEM = {
  ...MEMBER_REF,
  phone: "9800000101",
  address: "Biratnagar-5, Morang",
  status: "ACTIVE",
  joinedOn: "2026-06-01",
  savingsBalance: "641908.06",
  loanOutstanding: "50000.00",
};

export const MEMBER_DETAIL = {
  ...MEMBER_REF,
  gender: "FEMALE",
  dateOfBirth: "1990-05-15",
  phone: "9800000101",
  address: "Biratnagar-5, Morang",
  citizenshipNo: "25-01-75-10001",
  panNo: null,
  joinedOn: "2026-06-01",
  status: "ACTIVE",
  nominees: [{ id: "n1", fullName: "Ram Sharma", relation: "Spouse", phone: null }],
  savingsAccounts: [
    { id: "a1", accountNo: 3, balance: "2500.50", interestRate: "6.00", openedOn: "2026-06-02" },
  ],
  loans: [],
};

export const SAVINGS_ACCOUNT = {
  id: "a1",
  accountNo: 3,
  member: { ...MEMBER_REF, status: "ACTIVE" },
  balance: "2500.50",
  interestRate: "6.00",
  openedOn: "2026-06-02",
  transactions: [
    {
      id: "t1",
      type: "DEPOSIT",
      amount: "3000.00",
      date: "2026-11-01",
      note: null,
      balanceAfter: "3000.00",
      journalEntryNo: 1,
      createdBy: "Kiran Collector",
    },
    {
      id: "t2",
      type: "WITHDRAWAL",
      amount: "499.50",
      date: "2026-11-05",
      note: "Medical",
      balanceAfter: "2500.50",
      journalEntryNo: 2,
      createdBy: "Anita Accountant",
    },
  ],
};

export const DASHBOARD = {
  summary: {
    asOf: "2026-12-09",
    activeMembers: 12,
    savingsAccounts: 12,
    totalSavings: "641908.06",
    activeLoans: 6,
    loansOutstanding: "708527.93",
    overdueLoans: 2,
    overdueAmount: "51200.00",
    todayDeposits: "6000.00",
    todayRepayments: "5000.00",
    recentEntries: [
      {
        id: "j1",
        entryNo: 145,
        date: "2026-12-09",
        description: "Loan repayment L-0003",
        source: "LOAN",
        amount: "5000.00",
      },
    ],
  },
};

export const LOAN_PREVIEW = {
  preview: {
    totalPrincipal: "120000.00",
    totalInterest: "14400.00",
    totalPayable: "134400.00",
    installments: [
      {
        number: 1,
        dueDate: "2027-01-07",
        principalDue: "10000.00",
        interestDue: "1200.00",
        totalDue: "11200.00",
      },
      {
        number: 2,
        dueDate: "2027-02-07",
        principalDue: "10000.00",
        interestDue: "1200.00",
        totalDue: "11200.00",
      },
    ],
  },
};
