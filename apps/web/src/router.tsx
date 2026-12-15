import type { RouteObject } from "react-router";
import RequireAuth from "./auth/RequireAuth";
import RequireRole from "./auth/RequireRole";
import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import InterestPage from "./pages/InterestPage";
import JournalNewPage from "./pages/JournalNewPage";
import LedgerPage from "./pages/LedgerPage";
import LoanDetailPage from "./pages/LoanDetailPage";
import LoanNewPage from "./pages/LoanNewPage";
import LoansPage from "./pages/LoansPage";
import LoginPage from "./pages/LoginPage";
import MemberDetailPage from "./pages/MemberDetailPage";
import MemberFormPage from "./pages/MemberFormPage";
import MembersPage from "./pages/MembersPage";
import NotFoundPage from "./pages/NotFoundPage";
import ReportsPage from "./pages/ReportsPage";
import SavingsAccountPage from "./pages/SavingsAccountPage";
import SavingsPage from "./pages/SavingsPage";

export const routes: RouteObject[] = [
  { path: "/login", element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/",
        element: <Layout />,
        children: [
          {
            element: <RequireRole allow="staff" />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: "members", element: <MembersPage /> },
              { path: "members/new", element: <MemberFormPage /> },
              { path: "members/:id", element: <MemberDetailPage /> },
              { path: "members/:id/edit", element: <MemberFormPage /> },
              { path: "savings", element: <SavingsPage /> },
              { path: "savings/:id", element: <SavingsAccountPage /> },
              { path: "loans", element: <LoansPage /> },
              { path: "loans/:id", element: <LoanDetailPage /> },
              {
                element: <RequireRole allow="manager" />,
                children: [
                  { path: "savings/interest", element: <InterestPage /> },
                  { path: "loans/new", element: <LoanNewPage /> },
                  { path: "ledger", element: <LedgerPage /> },
                  { path: "ledger/new", element: <JournalNewPage /> },
                  { path: "reports", element: <ReportsPage /> },
                ],
              },
            ],
          },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
