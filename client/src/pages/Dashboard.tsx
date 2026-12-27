import { useEffect, useState, useMemo } from 'react';
import { ClockIcon, CheckCircleIcon, Share2Icon, ActivityIcon, SendIcon, AlertTriangleIcon, ShieldAlertIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { PLATFORMS } from '../assets/assets';

const Dashboard = () => {
    const { user } = useAuth();
    const [stats, setStats] = useState({
        scheduled: 0,
        scheduledToday: 0,
        published: 0,
        publishedToday: 0,
        failed: 0,
        drafts: 0,
        connectedAccounts: 0,
    });
    const [activities, setActivities] = useState<any[]>([]);
    const [incomingOtps, setIncomingOtps] = useState<any[]>([]);
    const [now, setNow] = useState(() => Date.now());

    const activeIncomingOtps = useMemo(
        () => incomingOtps.filter((req) => new Date(req.expiresAt).getTime() > now),
        [incomingOtps, now]
    );

    const fetchPendingOtps = async () => {
        try {
            const { data } = await api.get("/api/oauth/pending-otps");
            setIncomingOtps(data?.incomingRequests || []);
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const [postsRes, accountsRes, activityRes, otpRes] = await Promise.all([
                    api.get("/api/posts"),
                    api.get("/api/accounts"),
                    api.get("/api/activity"),
                    api.get("/api/oauth/pending-otps").catch(() => ({ data: { incomingRequests: [] } })),
                ]);

                const posts = postsRes.data;
                const todayStr = new Date().toISOString().slice(0, 10);
                const isToday = (dateStr?: string) => dateStr ? new Date(dateStr).toISOString().slice(0, 10) === todayStr : false;

                setStats({
                    scheduled: posts.filter((p: any) => p.status === 'scheduled').length,
                    scheduledToday: posts.filter((p: any) => p.status === 'scheduled' && isToday(p.createdAt)).length,
                    published: posts.filter((p: any) => p.status === 'published').length,
                    publishedToday: posts.filter((p: any) => p.status === 'published' && isToday(p.updatedAt)).length,
                    failed: posts.filter((p: any) => p.status === 'failed').length,
                    drafts: posts.filter((p: any) => p.status === 'draft').length,
                    connectedAccounts: accountsRes.data.filter((a: any) => a.status === 'connected').length,
                });
                setActivities(activityRes.data);
                setIncomingOtps(otpRes.data?.incomingRequests || []);
            } catch (error: any) {
                console.error("Error fetching dashboard data", error);
            }
        };
        fetchDashboardData();
    }, []);

    // Auto-poll pending OTPs so the alert disappears automatically once verified
    useEffect(() => {
        const intervalMs = activeIncomingOtps.length > 0 ? 3000 : 10000;
        const interval = setInterval(fetchPendingOtps, intervalMs);
        return () => clearInterval(interval);
    }, [activeIncomingOtps.length]);

    // 1-second timer so expired OTPs disappear from UI immediately after 1 minute
    useEffect(() => {
        if (incomingOtps.length === 0) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [incomingOtps.length]);

    const statCards = [
        {
            label: "Scheduled Posts",
            value: stats.scheduled,
            icon: ClockIcon,
            trend: stats.scheduledToday > 0 ? `+${stats.scheduledToday} today` : "In queue",
        },
        {
            label: "Published Posts",
            value: stats.published,
            icon: CheckCircleIcon,
            trend: stats.publishedToday > 0 ? `+${stats.publishedToday} today` : "All time",
        },
        {
            label: "Connected Accounts",
            value: stats.connectedAccounts,
            icon: Share2Icon,
            trend: `${stats.connectedAccounts} active`,
        },
        {
            label: "Failed / Drafts",
            value: stats.failed + stats.drafts,
            icon: AlertTriangleIcon,
            trend: stats.failed > 0 ? `${stats.failed} failed` : `${stats.drafts} drafts`,
        }
    ];

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return "Good Morning";
        if (hour < 18) return "Good Afternoon";
        return "Good Evening";
    };

    const formatPlatforms = (activity: any) => {
        if (activity.platform) {
            const match = PLATFORMS.find(p => p.id === activity.platform.toLowerCase());
            return (match ? match.name : activity.platform).toUpperCase();
        }
        if (activity.relatedPost?.platforms && activity.relatedPost.platforms.length > 0) {
            return activity.relatedPost.platforms
                .map((pl: string) => {
                    const match = PLATFORMS.find(p => p.id === pl.toLowerCase());
                    return (match ? match.name : pl).toUpperCase();
                })
                .join(", ");
        }
        if (activity.description && activity.description.toLowerCase().includes("published post to")) {
            const desc = activity.description.replace(/published post to\s*/i, "").trim();
            if (desc) {
                return desc.split(",").map((s: string) => {
                    const trimmed = s.trim();
                    const match = PLATFORMS.find(p => p.id === trimmed.toLowerCase());
                    return (match ? match.name : trimmed).toUpperCase();
                }).join(", ");
            }
        }
        return null;
    };

    return (
        <div className="space-y-8">
            {/* Welcome bar */}
            <div>
                <h2 className="text-2xl text-slate-900">{getGreeting()}, {user?.name || "User"}!</h2>
                <p className="text-slate-500 text-sm mt-0.5">Here is what's happening with your accounts today</p>
            </div>

            {/* Incoming OTP Verification Alert */}
            {activeIncomingOtps.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <ShieldAlertIcon className="size-5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-medium text-amber-900">
                                {activeIncomingOtps.length} permintaan verifikasi OTP akun sosial media
                            </p>
                            <p className="text-xs text-amber-700 mt-0.5">
                                Kode OTP: <span className="font-mono font-bold tracking-wider">{activeIncomingOtps[0].otpCode}</span> ({activeIncomingOtps[0].handle} - {activeIncomingOtps[0].platform}) • <span className="font-mono">{(() => { const s = Math.max(0, Math.ceil((new Date(activeIncomingOtps[0].expiresAt).getTime() - now) / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; })()}</span>
                            </p>
                        </div>
                    </div>
                    <Link to="/accounts" className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded-lg shrink-0 text-center transition-colors">
                        Kelola di Accounts
                    </Link>
                </div>
            )}

            {/* Stat cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {statCards.map((card) => (
                    <div key={card.label} className="bg-white hover:bg-red-50 relative border border-slate-200 rounded-2xl p-5 hover:border-red-200 transition-all">
                        <div className="flex items-center justify-between mb-4">
                            <div className="text-3xl font-medium text-slate-800 tabular-nums">{card.value}</div>
                            <div className="text-xs absolute right-4 top-4 text-red-500 flex items-center gap-1">
                                <card.icon className="size-3" />
                                {card.trend}
                            </div>
                        </div>
                        <p className="text-sm text-slate-500 mt-1">{card.label}</p>
                    </div>
                ))}
            </div>

            {/* Activity Feed */}
            <div className='bg-white rounded-2xl border border-slate-200 overflow-hidden'>
                <div className='flex items-center justify-between px-6 py-4 border-b border-slate-100'>
                    <h2 className='text-slate-900'>Recent Activity</h2>
                    <span className='text-sm text-slate-400'>{activities.length} events</span>
                </div>

                {activities.length === 0 ? (
                    <div className='flex flex-col items-center justify-center py-16 px-6'>
                        <div className='size-12 bg-slate-100 rounded-xl flex items-center justify-center mb-3'>
                            <ActivityIcon className='size-6 text-slate-400' />
                        </div>
                        <p className='text-slate-500'>No activity yet</p>
                        <p className='text-slate-400 text-sm mt-1'>Connect accounts and schedule posts to see events here.</p>
                    </div>
                ) : (
                    <div className='divide-y divide-slate-50'>
                        {activities.map((activity) => {
                            const platformText = formatPlatforms(activity);
                            const displayDescription = platformText 
                                ? `Published post to ${platformText}` 
                                : activity.description;

                            return (
                                <div key={activity._id} className='flex items-start gap-4 px-6 py-4 hover:bg-slate-50/50 transition-colors'>
                                    <div className='size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 bg-zinc-100 text-zinc-600'>
                                        <SendIcon className="size-4" />
                                    </div>
                                    <div className='flex-1 min-w-0'>
                                        <div className='flex items-center justify-between gap-2 mb-1'>
                                            <span className='text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium'>Published</span>
                                            <span className='text-xs text-slate-400 shrink-0'>{new Date(activity.createdAt).toLocaleString()}</span>
                                        </div>
                                        <p className='text-sm text-slate-600 mt-1'>{displayDescription}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default Dashboard;
