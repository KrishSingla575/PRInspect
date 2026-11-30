import { useEffect, useState } from "react";
import type { ActivityItem } from "../components/dashboard/RecentActivity";
import RecentActivity from "../components/dashboard/RecentActivity";
import StatCard from "../components/dashboard/StatCard";
import { apiRequest } from "../services/api";
import { listAllReviews, type ReviewRecord } from "../services/reviews";

export type DashboardStats = {
  repositories: number;
  pullRequests: number;
  completedReviews: number;
  criticalFindings: number;
};

export type DashboardProps = {
  stats?: Partial<DashboardStats>;
  activity?: ActivityItem[];
};

type RepositoryRecord = {
  recordId: string;
  data: {
    owner: string;
    name: string;
    fullName?: string;
  };
};

const emptyStats: DashboardStats = {
  repositories: 0,
  pullRequests: 0,
  completedReviews: 0,
  criticalFindings: 0,
};

export default function Dashboard({ stats: propStats, activity: propActivity }: DashboardProps) {
  const [liveStats, setLiveStats] = useState<DashboardStats>(emptyStats);
  const [liveActivity, setLiveActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(!propStats);

  useEffect(() => {
    if (propStats) return;

    let active = true;
    Promise.all([
      apiRequest<{ repositories: RepositoryRecord[] }>("/api/github/repositories").catch(() => ({ repositories: [] })),
      listAllReviews().catch(() => ({ reviews: [] as ReviewRecord[] })),
    ])
      .then(([repoData, reviewData]) => {
        if (!active) return;

        const repos = repoData.repositories || [];
        const reviews = reviewData.reviews || [];

        let criticalCount = 0;
        let completedCount = 0;

        for (const rev of reviews) {
          if (rev.data.status === "completed") {
            completedCount++;
          }
          criticalCount += rev.data.criticalCount || 0;
        }

        setLiveStats({
          repositories: repos.length,
          pullRequests: reviews.length,
          completedReviews: completedCount,
          criticalFindings: criticalCount,
        });

        const activityItems: ActivityItem[] = reviews.slice(0, 10).map((r) => ({
          id: r.recordId,
          title: r.data.summary || "AI Pull Request Code Review",
          description: `${r.data.totalFindings} findings identified (${r.data.criticalCount} critical, ${r.data.highCount} high)`,
          status: r.data.status,
        }));

        setLiveActivity(activityItems);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [propStats]);

  const counts = propStats ? { ...emptyStats, ...propStats } : liveStats;
  const activity = propActivity ?? liveActivity;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header>
        <p className="mb-2 text-xs font-medium text-indigo-300">Developer workspace</p>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Overview</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
          A clear view of your repositories, pull requests, and automated AI code reviews.
        </p>
      </header>

      <section aria-label="Workspace metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Repositories"
          value={loading ? "…" : counts.repositories}
          description="Connected repositories"
          accentClassName="bg-indigo-400/10 text-indigo-300"
        />
        <StatCard
          title="Pull requests"
          value={loading ? "…" : counts.pullRequests}
          description="Tracked pull requests"
          accentClassName="bg-sky-400/10 text-sky-300"
        />
        <StatCard
          title="Completed reviews"
          value={loading ? "…" : counts.completedReviews}
          description="Reviews completed"
          accentClassName="bg-violet-400/10 text-violet-300"
        />
        <StatCard
          title="Critical findings"
          value={loading ? "…" : counts.criticalFindings}
          description="Critical severity findings"
          accentClassName="bg-amber-400/10 text-amber-300"
        />
      </section>

      <RecentActivity items={activity} />
    </div>
  );
}
