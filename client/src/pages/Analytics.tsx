import { useEffect, useState } from "react";
import { BarChart3Icon, CheckCircle2Icon, ImageIcon, SparklesIcon, TrendingUpIcon } from "lucide-react";
import api from "../api/axios";
import { PLATFORMS } from "../assets/assets";
import toast from "react-hot-toast";

const Analytics = () => {
  const [analytics, setAnalytics] = useState<any>(null);
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [analyticsRes, mediaRes] = await Promise.all([
          api.get("/api/posts/analytics"),
          api.get("/api/posts/media"),
        ]);
        setAnalytics(analyticsRes.data);
        setMedia(mediaRes.data || []);
      } catch (error: any) {
        toast.error(error?.response?.data?.message || "Failed to load analytics");
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="size-8 border-4 border-red-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const statusCounts = analytics?.statusCounts || { scheduled: 0, published: 0, draft: 0, failed: 0 };
  const platformCounts = analytics?.platformCounts || {};
  const dailySeries: any[] = analytics?.dailySeries || [];
  const maxDaily = Math.max(
    1,
    ...dailySeries.map((d) => d.published + d.scheduled + d.failed)
  );
  const totalPlatformPosts = Math.max(
    1,
    Object.values(platformCounts).reduce((acc: number, v: any) => acc + Number(v || 0), 0)
  );

  return (
    <div className="space-y-8 max-w-6xl">
      <div>
        <h2 className="text-2xl text-slate-900">Analytics & Media Library</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Track publishing performance, platform distribution, and reusable media assets
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs uppercase">Total Posts</span>
            <BarChart3Icon className="size-4 text-red-500" />
          </div>
          <div className="text-3xl font-medium text-slate-900 tabular-nums">{analytics?.totalPosts || 0}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs uppercase">Success Rate</span>
            <CheckCircle2Icon className="size-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-medium text-slate-900 tabular-nums">{analytics?.successRate ?? 100}%</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs uppercase">AI Generations</span>
            <SparklesIcon className="size-4 text-amber-500" />
          </div>
          <div className="text-3xl font-medium text-slate-900 tabular-nums">{analytics?.totalGenerations || 0}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs uppercase">Media Assets</span>
            <ImageIcon className="size-4 text-blue-500" />
          </div>
          <div className="text-3xl font-medium text-slate-900 tabular-nums">{media.length}</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 14-Day Activity Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUpIcon className="size-4 text-red-500" />
              <h3 className="text-slate-900 font-medium text-sm">14-Day Publishing Activity</h3>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-emerald-500" /> Published</span>
              <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-blue-500" /> Scheduled</span>
              <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-red-500" /> Failed</span>
            </div>
          </div>

          <div className="h-48 flex items-end gap-2 pt-4">
            {dailySeries.map((day) => {
              const total = day.published + day.scheduled + day.failed;
              const pubH = Math.round((day.published / maxDaily) * 100);
              const schH = Math.round((day.scheduled / maxDaily) * 100);
              const failH = Math.round((day.failed / maxDaily) * 100);

              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                  <div className="w-full h-36 flex flex-col justify-end gap-0.5 bg-slate-50 rounded-lg p-1 overflow-hidden" title={`${day.date}: ${total} posts`}>
                    {day.failed > 0 && <div style={{ height: `${Math.max(8, failH)}%` }} className="w-full bg-red-500 rounded-sm" />}
                    {day.scheduled > 0 && <div style={{ height: `${Math.max(8, schH)}%` }} className="w-full bg-blue-500 rounded-sm" />}
                    {day.published > 0 && <div style={{ height: `${Math.max(8, pubH)}%` }} className="w-full bg-emerald-500 rounded-sm" />}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Platform & Status Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-slate-900 font-medium text-sm mb-4">Platform Distribution</h3>
            <div className="space-y-3">
              {PLATFORMS.map((p) => {
                const count = platformCounts[p.id] || 0;
                const pct = Math.round((count / totalPlatformPosts) * 100);
                return (
                  <div key={p.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                        <p.icon className="size-3.5" />
                        {p.name}
                      </span>
                      <span className="text-slate-500">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-red-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-slate-900 font-medium text-sm mb-3">Status Breakdown</h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800">
                <div className="font-bold text-lg">{statusCounts.published}</div>
                <div>Published</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 text-blue-800">
                <div className="font-bold text-lg">{statusCounts.scheduled}</div>
                <div>Scheduled</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-100 text-slate-700">
                <div className="font-bold text-lg">{statusCounts.draft}</div>
                <div>Drafts</div>
              </div>
              <div className="p-3 rounded-xl bg-red-50 text-red-700">
                <div className="font-bold text-lg">{statusCounts.failed}</div>
                <div>Failed</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Media Library Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-slate-900 font-medium text-sm">Media Library ({media.length})</h3>
          <span className="text-xs text-slate-400">Uploaded & AI-generated assets</span>
        </div>

        {media.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            No media assets yet. Upload media in Scheduler or generate images in AI Composer.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {media.map((item, idx) => (
              <div key={idx} className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-square">
                {item.type === "video" ? (
                  <video src={item.url} className="w-full h-full object-cover" controls />
                ) : (
                  <img src={item.url} alt={item.label || "media"} className="w-full h-full object-cover" />
                )}
                <span className="absolute top-2 left-2 text-[10px] px-2 py-0.5 rounded-full bg-slate-900/70 text-white uppercase">
                  {item.source}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Analytics;
