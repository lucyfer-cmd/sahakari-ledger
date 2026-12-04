import { useEffect, useState } from "react";

type ApiStatus = "checking" | "online" | "offline";

const statusStyles: Record<ApiStatus, { label: string; dot: string }> = {
  checking: { label: "Checking API...", dot: "bg-amber-400" },
  online: { label: "API online", dot: "bg-emerald-500" },
  offline: { label: "API offline", dot: "bg-red-500" },
};

export default function App() {
  const [status, setStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    let cancelled = false;

    fetch("/api/health")
      .then((res) => {
        if (!cancelled) setStatus(res.ok ? "online" : "offline");
      })
      .catch(() => {
        if (!cancelled) setStatus("offline");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const { label, dot } = statusStyles[status];

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-3xl font-bold text-slate-900">Sahakari Ledger</h1>
        <p className="mt-1 text-lg text-slate-500">सहकारी खाता</p>
        <p className="mt-4 text-sm text-slate-600">
          Ledger and accounting for savings and credit cooperatives in Nepal.
        </p>
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-700">
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
          <span>{label}</span>
        </div>
      </div>
    </main>
  );
}
