import type { RouteObject } from "react-router";
import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import NotFoundPage from "./pages/NotFoundPage";
import PlaceholderPage from "./pages/PlaceholderPage";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "members", element: <PlaceholderPage section="members" /> },
      { path: "savings", element: <PlaceholderPage section="savings" /> },
      { path: "loans", element: <PlaceholderPage section="loans" /> },
      { path: "reports", element: <PlaceholderPage section="reports" /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
