"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import Sidebar from "@/components/Sidebar";
import MobileHeader from "@/components/MobileHeader";
import AiRecommendationCard from "@/components/AiRecommendationCard";
import DashboardGreeting from "@/components/dashboard/DashboardGreeting";
import KpiCards from "@/components/dashboard/KpiCards";
import StreakRecoveryCard from "@/components/dashboard/StreakRecoveryCard";
import WeeklyCompletionChart from "@/components/dashboard/WeeklyCompletionChart";
import PriorityDonut from "@/components/dashboard/PriorityDonut";
import UpcomingTasks from "@/components/dashboard/UpcomingTasks";
import RecentAchievements from "@/components/dashboard/RecentAchievements";
import {
  DashboardEmpty,
  DashboardError,
  DashboardSkeleton,
} from "@/components/dashboard/DashboardStates";
import { useDashboardSummary } from "@/hooks/useDashboardSummary";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [showSidebar, setShowSidebar] = useState(false);
  const summary = useDashboardSummary(status === "authenticated");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  const displayName =
    summary.data?.user.name?.split(" ")[0] ||
    session?.user?.name?.split(" ")[0] ||
    session?.user?.email?.split("@")[0] ||
    "por aqui";

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Necessário para os toasts do modal "O que fazer agora?" */}
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />

      <MobileHeader onOpenSidebar={() => setShowSidebar(true)} />
      <Sidebar isOpen={showSidebar} onClose={() => setShowSidebar(false)} />

      <main className="mx-auto max-w-7xl px-4 py-6 lg:ml-[290px] lg:px-8 lg:pt-8 lg:pb-8">
        {status === "loading" || summary.status === "loading" ? (
          <DashboardSkeleton />
        ) : summary.status === "error" ? (
          <DashboardError message={summary.error} onRetry={summary.reload} />
        ) : (
          <div className="space-y-6">
            <DashboardGreeting name={displayName} summary={summary.data} />

            {summary.data.isEmpty ? (
              <DashboardEmpty />
            ) : (
              <>
                <KpiCards summary={summary.data} />

                {summary.data.streakRecovery && (
                  <StreakRecoveryCard
                    offer={summary.data.streakRecovery}
                    onRestored={summary.reload}
                  />
                )}

                <AiRecommendationCard />

                {/*
                  Grid de seções independentes (DashboardCard).
                  v2: adicionar aqui Heatmap de atividade, Backlog parado,
                  Agenda de hoje (timeline), Metas semanais e Melhor horário,
                  cada um como um novo card + campo no /api/dashboard/summary.
                */}
                <div className="grid grid-cols-1 min-w-0 gap-6 lg:grid-cols-3">
                  <WeeklyCompletionChart
                    data={summary.data.completedLast7Days}
                    today={summary.data.today}
                    className="lg:col-span-2"
                  />
                  <PriorityDonut data={summary.data.priorityDistribution} />
                  <UpcomingTasks
                    tasks={summary.data.upcomingTasks}
                    today={summary.data.today}
                    className="lg:col-span-2"
                  />
                  <RecentAchievements achievements={summary.data.achievements} />
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
