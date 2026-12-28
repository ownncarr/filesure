"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "./workspace";
import Dashboard from "./dashboard";
export default function DashboardScreen() {
  const { dataset, ready } = useWorkspace(),
    router = useRouter();
  useEffect(() => {
    if (ready && !dataset) router.replace("/source");
  }, [ready, dataset, router]);
  if (!ready || !dataset)
    return (
      <main id="main" className="loading-screen" role="status">
        {ready
          ? "Choose a source to start your analysis…"
          : "Restoring your analysis…"}
      </main>
    );
  return <Dashboard />;
}
