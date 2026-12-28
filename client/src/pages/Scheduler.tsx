import { useState, useEffect, useMemo } from "react";
import { PLATFORMS } from "../assets/assets";
import {
  XIcon,
  CalendarIcon,
  ClockIcon,
  ArrowRightIcon,
  CalendarDaysIcon,
  SendIcon,
  ListIcon,
  EyeIcon,
  Trash2Icon,
  Edit3Icon,
  RotateCcwIcon,
  FileTextIcon,
  AlertCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ImageIcon,
  HeartIcon,
  MessageCircleIcon,
  Share2Icon,
  ThumbsUpIcon,
  PlayIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

const PLATFORM_LIMITS: Record<string, number> = {
  twitter: 280,
  x: 280,
  tiktok: 2200,
  instagram: 2200,
  youtube: 5000,
};

type QueueTab = "scheduled" | "draft" | "published" | "failed";
type ViewMode = "list" | "calendar";

const CONTENT_PILLARS = [
  {
    id: "education",
    label: "Edukasi",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
  },
  {
    id: "entertainment",
    label: "Hiburan",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
    dot: "bg-purple-500",
  },
  {
    id: "promotion",
    label: "Promo",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  {
    id: "storytelling",
    label: "Storytelling",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
    dot: "bg-teal-500",
  },
  {
    id: "behind_the_scenes",
    label: "Behind the Scenes",
    badge: "bg-pink-50 text-pink-700 border-pink-200",
    dot: "bg-pink-500",
  },
  {
    id: "other",
    label: "Lainnya",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  },
] as const;

const getPillarMeta = (pillarId?: string) =>
  CONTENT_PILLARS.find((p) => p.id === pillarId) || CONTENT_PILLARS[CONTENT_PILLARS.length - 1];

const Scheduler = () => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [pillar, setPillar] = useState<string>("education");
  const [pillarFilter, setPillarFilter] = useState<string>("all");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [existingMediaUrl, setExistingMediaUrl] = useState<string | null>(null);
  const [existingMediaType, setExistingMediaType] = useState<"image" | "video" | null>(null);
  const [loading, setLoading] = useState(false);

  // View & Tabs
  const [queueTab, setQueueTab] = useState<QueueTab>("scheduled");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [showPreview, setShowPreview] = useState(false);
  const [previewPlatform, setPreviewPlatform] = useState<string>("tiktok");

  // Calendar state
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Media Library modal state
  const [showMediaLibrary, setShowMediaLibrary] = useState(false);
  const [mediaLibrary, setMediaLibrary] = useState<any[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const fetchPosts = async () => {
    try {
      const { data } = await api.get("/api/posts");
      setPosts(data);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
    }
  };

  useEffect(() => {
    fetchPosts();
    const interval = setInterval(fetchPosts, 10000);
    return () => clearInterval(interval);
  }, []);

  const counts = useMemo(() => ({
    scheduled: posts.filter((p) => p.status === "scheduled").length,
    draft: posts.filter((p) => p.status === "draft").length,
    published: posts.filter((p) => p.status === "published").length,
    failed: posts.filter((p) => p.status === "failed").length,
  }), [posts]);

  const filteredPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.status === queueTab &&
          (pillarFilter === "all" || (p.pillar || "other") === pillarFilter)
      ),
    [posts, queueTab, pillarFilter]
  );

  // Dynamic character limit based on selected platforms
  const activeLimitInfo = useMemo(() => {
    if (selectedPlatforms.length === 0) {
      return { limit: 2200, label: "Default" };
    }
    let minLimit = Infinity;
    let limitingPlatform = "";
    for (const pl of selectedPlatforms) {
      const lim = PLATFORM_LIMITS[pl.toLowerCase()] ?? 2200;
      if (lim < minLimit) {
        minLimit = lim;
        limitingPlatform = pl.toUpperCase();
      }
    }
    return { limit: minLimit, label: limitingPlatform };
  }, [selectedPlatforms]);

  const isOverLimit = content.length > activeLimitInfo.limit;

  const previewMediaSrc = useMemo(() => {
    if (mediaFile) return URL.createObjectURL(mediaFile);
    return existingMediaUrl || null;
  }, [mediaFile, existingMediaUrl]);

  const previewMediaKind = useMemo(() => {
    if (mediaFile) return mediaFile.type.startsWith("video/") ? "video" : "image";
    return existingMediaType || "image";
  }, [mediaFile, existingMediaType]);

  useEffect(() => {
    if (selectedPlatforms.length > 0 && !selectedPlatforms.includes(previewPlatform)) {
      setPreviewPlatform(selectedPlatforms[0]);
    }
  }, [selectedPlatforms, previewPlatform]);

  const togglePlatform = (id: string) =>
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );

  const resetForm = () => {
    setEditingPostId(null);
    setTitle("");
    setContent("");
    setScheduledDate("");
    setScheduledTime("");
    setSelectedPlatforms([]);
    setPillar("education");
    setMediaFile(null);
    setExistingMediaUrl(null);
    setExistingMediaType(null);
  };

  const handleEditPost = (post: any) => {
    setEditingPostId(post._id);
    setTitle(post.title || "");
    setContent(post.content || "");
    setSelectedPlatforms(post.platforms || []);
    setPillar(post.pillar || "other");
    setMediaFile(null);
    setExistingMediaUrl(post.mediaUrl || null);
    setExistingMediaType(post.mediaType || null);

    if (post.scheduledFor) {
      const d = new Date(post.scheduledFor);
      const localDate = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      const [datePart, timePart] = localDate.split("T");
      setScheduledDate(datePart);
      setScheduledTime(timePart);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (targetStatus: "scheduled" | "draft", publishNow = false) => {
    if (!content.trim()) {
      toast.error("Content is required");
      return;
    }
    if (selectedPlatforms.length === 0) {
      toast.error("Select at least one platform");
      return;
    }
    if (isOverLimit) {
      toast.error(`Content exceeds ${activeLimitInfo.limit} character limit for ${activeLimitInfo.label}`);
      return;
    }
    if (selectedPlatforms.includes("instagram") && !mediaFile && !existingMediaUrl) {
      toast.error("Instagram requires an image or video");
      return;
    }
    if (targetStatus === "scheduled" && !publishNow && (!scheduledDate || !scheduledTime)) {
      toast.error("Select date and time");
      return;
    }

    const scheduledFor =
      scheduledDate && scheduledTime
        ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
        : new Date().toISOString();

    setLoading(true);
    try {
      if (editingPostId) {
        await api.patch(`/api/posts/${editingPostId}`, {
          content,
          title,
          platforms: selectedPlatforms,
          pillar,
          scheduledFor,
          status: targetStatus,
          mediaUrl: existingMediaUrl || "",
          mediaType: existingMediaType || "",
        });
        if (publishNow) {
          await api.post(`/api/posts/${editingPostId}/publish`);
          toast.success("Post published!");
        } else {
          toast.success(targetStatus === "draft" ? "Draft updated!" : "Post updated!");
        }
      } else {
        const formData = new FormData();
        formData.append("content", content);
        if (title) formData.append("title", title);
        formData.append("scheduledFor", scheduledFor);
        formData.append("status", targetStatus);
        formData.append("platforms", JSON.stringify(selectedPlatforms));
        formData.append("pillar", pillar);
        if (publishNow) formData.append("publishNow", "true");
        if (mediaFile) {
          formData.append("media", mediaFile);
        } else if (existingMediaUrl) {
          formData.append("mediaUrl", existingMediaUrl);
          if (existingMediaType) formData.append("mediaType", existingMediaType);
        }

        await api.post("/api/posts", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        toast.success(
          publishNow
            ? "Post published!"
            : targetStatus === "draft"
            ? "Saved as draft!"
            : "Post scheduled!"
        );
      }

      resetForm();
      fetchPosts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    try {
      await api.delete(`/api/posts/${id}`);
      toast.success("Post deleted");
      if (editingPostId === id) resetForm();
      fetchPosts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to delete post");
    }
  };

  const handleRetryOrPublish = async (id: string, action: "retry" | "publish") => {
    const toastId = toast.loading(action === "retry" ? "Retrying post..." : "Publishing post...");
    try {
      await api.post(`/api/posts/${id}/${action}`);
      toast.success("Post published!", { id: toastId });
      fetchPosts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Publish failed", { id: toastId });
      fetchPosts();
    }
  };

  const openMediaLibrary = async () => {
    setShowMediaLibrary(true);
    setLoadingMedia(true);
    try {
      const { data } = await api.get("/api/posts/media");
      setMediaLibrary(data);
    } catch (error: any) {
      toast.error("Failed to load media library");
    } finally {
      setLoadingMedia(false);
    }
  };

  // Calendar grid calculation
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [calendarMonth]);

  const statusPillColor: Record<string, string> = {
    scheduled: "bg-blue-50 text-blue-700 border-blue-200",
    published: "bg-emerald-50 text-emerald-700 border-emerald-200",
    draft: "bg-slate-100 text-slate-600 border-slate-200",
    failed: "bg-red-50 text-red-700 border-red-200",
  };

  return (
    <div className="flex flex-col xl:flex-row gap-6 h-full">
      {/* — Compose panel — */}
      <div className="w-full xl:w-[420px] shrink-0 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg text-slate-800 font-medium">
              {editingPostId ? "Edit Post" : "Compose Post"}
            </h2>
            <div className="flex items-center gap-2">
              {editingPostId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-md border border-slate-200"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  showPreview
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <EyeIcon className="size-3.5" />
                Preview
              </button>
            </div>
          </div>

          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit("scheduled", false);
            }}
          >
            {/* Platforms */}
            <div>
              <label className="block text-xs text-slate-500 uppercase mb-2">Platforms</label>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map((p) => {
                  const active = selectedPlatforms.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlatform(p.id)}
                      className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-all duration-150 ${
                        active
                          ? "bg-red-50 border-red-300 text-red-600"
                          : "border-slate-200 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <p.icon className="size-4" />
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Content Pillar */}
            <div>
              <label className="block text-xs text-slate-500 uppercase mb-2">Content Pillar</label>
              <div className="flex flex-wrap gap-2">
                {CONTENT_PILLARS.map((cp) => {
                  const active = pillar === cp.id;
                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => setPillar(cp.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-all ${
                        active
                          ? `${cp.badge} ring-1 ring-offset-1 ring-slate-300`
                          : "border-slate-200 text-slate-500 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <span className={`size-2 rounded-full ${cp.dot}`} />
                      {cp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional YouTube Title */}
            {selectedPlatforms.includes("youtube") && (
              <div>
                <label className="block text-xs text-slate-500 uppercase mb-2">YouTube Video Title</label>
                <input
                  type="text"
                  placeholder="Enter a catchy YouTube title..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm outline-none focus:border-red-300"
                />
              </div>
            )}

            {/* Content */}
            <div>
              <label className="block text-xs text-slate-500 uppercase mb-2">Content</label>
              <textarea
                required
                rows={5}
                placeholder="What do you want to share today?"
                className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 text-sm placeholder-slate-400 outline-none resize-none focus:border-red-300"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <div
                className={`flex items-center justify-between text-xs mt-1.5 font-medium ${
                  isOverLimit ? "text-red-500" : "text-slate-400"
                }`}
              >
                <span>Limit: {activeLimitInfo.label}</span>
                <span>
                  {content.length}/{activeLimitInfo.limit}
                </span>
              </div>
            </div>

            {/* Media upload & Media Library */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-slate-500 uppercase">Media (optional)</label>
                <button
                  type="button"
                  onClick={openMediaLibrary}
                  className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 font-medium"
                >
                  <ImageIcon className="size-3.5" />
                  Media Library
                </button>
              </div>
              {previewMediaSrc ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  {previewMediaKind === "image" ? (
                    <img src={previewMediaSrc} alt="preview" className="w-full h-40 object-cover" />
                  ) : (
                    <video src={previewMediaSrc} className="w-full h-40 object-cover" controls />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMediaFile(null);
                      setExistingMediaUrl(null);
                      setExistingMediaType(null);
                    }}
                    className="absolute top-2 right-2 size-7 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-full flex items-center justify-center transition-colors"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-5 py-8 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-red-300 hover:bg-red-50/30 transition-all group">
                  <span className="text-sm text-slate-500 group-hover:text-red-600 transition-colors">
                    Click to upload image or video
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        setMediaFile(e.target.files[0]);
                        setExistingMediaUrl(null);
                      }
                    }}
                  />
                </label>
              )}
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 uppercase mb-2">Date</label>
                <div className="relative">
                  <CalendarIcon className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="date"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 uppercase mb-2">Time</label>
                <div className="relative">
                  <ClockIcon className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="time"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-sm outline-none"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-red-500 hover:bg-red-600 transition-all text-white rounded-lg text-sm font-medium"
              >
                {loading ? (
                  <>
                    <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    {editingPostId ? "Update Schedule" : "Schedule Post"}
                    <ArrowRightIcon className="size-4" />
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSubmit("draft", false)}
                  className="py-2.5 px-3 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition-colors"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSubmit("scheduled", true)}
                  className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                >
                  <SendIcon className="size-3.5" />
                  Publish Now
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Live Post Preview Card */}
        {showPreview && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">Live Post Preview</span>
              <div className="flex gap-1.5">
                {PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewPlatform(p.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 ${
                      previewPlatform === p.id
                        ? "bg-red-50 text-red-600 border border-red-200"
                        : "bg-slate-50 text-slate-500 border border-slate-200"
                    }`}
                  >
                    <p.icon className="size-3" />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {previewPlatform === "tiktok" ? (
              <div className="mx-auto w-64 h-[400px] bg-slate-950 rounded-2xl overflow-hidden relative text-white flex flex-col justify-end p-4 shadow-lg">
                {previewMediaSrc ? (
                  previewMediaKind === "image" ? (
                    <img src={previewMediaSrc} alt="TikTok preview" className="absolute inset-0 w-full h-full object-cover opacity-80" />
                  ) : (
                    <video src={previewMediaSrc} className="absolute inset-0 w-full h-full object-cover opacity-80" muted />
                  )
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-b from-slate-800 to-slate-950 flex items-center justify-center text-slate-600 text-xs">
                    No media attached
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <div className="relative z-10 flex items-end justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold">@{user?.name?.toLowerCase().replace(/\s+/g, "") || "creator"}</p>
                    <p className="text-[11px] text-slate-200 line-clamp-3 mt-1 whitespace-pre-wrap">
                      {content || "Your TikTok caption will appear here..."}
                    </p>
                  </div>
                  <div className="flex flex-col items-center gap-3 text-white/90">
                    <HeartIcon className="size-5" />
                    <MessageCircleIcon className="size-5" />
                    <Share2Icon className="size-5" />
                  </div>
                </div>
              </div>
            ) : previewPlatform === "instagram" ? (
              <div className="mx-auto w-72 border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-3 py-2.5 flex items-center gap-2 border-b border-slate-100">
                  <div className="size-6 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-bold">
                    {user?.name?.charAt(0).toUpperCase() || "U"}
                  </div>
                  <span className="text-xs font-semibold text-slate-800">
                    {user?.name?.toLowerCase().replace(/\s+/g, "") || "creator"}
                  </span>
                </div>
                <div className="aspect-square bg-slate-100 flex items-center justify-center">
                  {previewMediaSrc ? (
                    previewMediaKind === "image" ? (
                      <img src={previewMediaSrc} alt="Instagram preview" className="w-full h-full object-cover" />
                    ) : (
                      <video src={previewMediaSrc} className="w-full h-full object-cover" controls />
                    )
                  ) : (
                    <span className="text-xs text-slate-400">Image / Video required</span>
                  )}
                </div>
                <div className="p-3 space-y-1.5">
                  <div className="flex items-center gap-3 text-slate-700">
                    <HeartIcon className="size-4" />
                    <MessageCircleIcon className="size-4" />
                    <Share2Icon className="size-4" />
                  </div>
                  <p className="text-xs text-slate-700 line-clamp-3 whitespace-pre-wrap">
                    <span className="font-semibold mr-1">{user?.name?.toLowerCase().replace(/\s+/g, "") || "creator"}</span>
                    {content || "Your Instagram caption will appear here..."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="aspect-video bg-slate-900 relative flex items-center justify-center">
                  {previewMediaSrc ? (
                    previewMediaKind === "image" ? (
                      <img src={previewMediaSrc} alt="YouTube preview" className="w-full h-full object-cover" />
                    ) : (
                      <video src={previewMediaSrc} className="w-full h-full object-cover" controls />
                    )
                  ) : (
                    <PlayIcon className="size-10 text-white/40" />
                  )}
                </div>
                <div className="p-3.5 space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">
                    {title || "Your YouTube Video Title"}
                  </h4>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{user?.name || "Your Channel"}</span>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1"><ThumbsUpIcon className="size-3.5" /> Like</span>
                      <span className="flex items-center gap-1"><Share2Icon className="size-3.5" /> Share</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-3 whitespace-pre-wrap pt-1 border-t border-slate-100">
                    {content || "Your YouTube video description will appear here..."}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* — Queue & Calendar Panels — */}
      <div className="flex-1 flex flex-col gap-5 min-w-0">
        {/* Top Controls: View Mode, Pillar Filter & Status Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setViewMode("list")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "list" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                }`}
              >
                <ListIcon className="size-3.5" />
                Queue
              </button>
              <button
                onClick={() => setViewMode("calendar")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "calendar" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                }`}
              >
                <CalendarDaysIcon className="size-3.5" />
                Calendar
              </button>
            </div>

            <select
              value={pillarFilter}
              onChange={(e) => setPillarFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 outline-none"
              title="Filter by Content Pillar"
            >
              <option value="all">All Pillars</option>
              {CONTENT_PILLARS.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.label}
                </option>
              ))}
            </select>
          </div>

          {viewMode === "list" && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
              {(
                [
                  { id: "scheduled", label: "Upcoming", count: counts.scheduled },
                  { id: "draft", label: "Drafts", count: counts.draft },
                  { id: "published", label: "Published", count: counts.published },
                  { id: "failed", label: "Failed", count: counts.failed },
                ] as { id: QueueTab; label: string; count: number }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setQueueTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    queueTab === tab.id
                      ? "bg-red-500 text-white"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      queueTab === tab.id
                        ? "bg-white/20 text-white"
                        : tab.id === "failed" && tab.count > 0
                        ? "bg-red-100 text-red-600"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content Area */}
        {viewMode === "list" ? (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex-1">
            <div className="divide-y divide-slate-100">
              {filteredPosts.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-sm">
                  <FileTextIcon className="size-8 mx-auto mb-2 text-slate-300" />
                  No {queueTab} posts found
                </div>
              ) : (
                filteredPosts.map((post) => (
                  <div key={post._id} className="px-5 py-4 hover:bg-slate-50/60 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex gap-2 items-center">
                        <div className="flex gap-1.5 items-center">
                          {(post.platforms || []).map((pl: string) => {
                            const meta = PLATFORMS.find((p) => p.id === pl);
                            return meta ? <meta.icon key={pl} className="size-3.5 text-slate-500" /> : null;
                          })}
                        </div>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full border capitalize ${statusPillColor[post.status] || ""}`}>
                          {post.status}
                        </span>
                        {(() => {
                          const pm = getPillarMeta(post.pillar);
                          return (
                            <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${pm.badge}`}>
                              <span className={`size-1.5 rounded-full ${pm.dot}`} />
                              {pm.label}
                            </span>
                          );
                        })()}
                        {post.mediaType && (
                          <span className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded capitalize">
                            {post.mediaType}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">
                          {new Date(post.scheduledFor || post.createdAt).toLocaleString()}
                        </span>

                        {/* Action Buttons */}
                        {(post.status === "scheduled" || post.status === "draft" || post.status === "failed") && (
                          <button
                            onClick={() => handleEditPost(post)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Edit Post"
                          >
                            <Edit3Icon className="size-3.5" />
                          </button>
                        )}
                        {(post.status === "scheduled" || post.status === "draft") && (
                          <button
                            onClick={() => handleRetryOrPublish(post._id, "publish")}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="Publish Now"
                          >
                            <SendIcon className="size-3.5" />
                          </button>
                        )}
                        {post.status === "failed" && (
                          <button
                            onClick={() => handleRetryOrPublish(post._id, "retry")}
                            className="flex items-center gap-1 px-2.5 py-1 text-xs bg-red-50 text-red-600 hover:bg-red-100 rounded-lg font-medium transition-colors"
                          >
                            <RotateCcwIcon className="size-3" />
                            Retry
                          </button>
                        )}
                        <button
                          onClick={() => handleDeletePost(post._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Post"
                        >
                          <Trash2Icon className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    {post.title && <p className="text-xs font-semibold text-slate-700 mb-1">{post.title}</p>}
                    <p className="text-sm text-slate-600 line-clamp-2">{post.content}</p>

                    {post.status === "failed" && post.errorMessage && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-red-600 bg-red-50 px-3 py-1.5 rounded-lg">
                        <AlertCircleIcon className="size-3.5 shrink-0" />
                        <span className="truncate">{post.errorMessage}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          /* Monthly Content Calendar View */
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-slate-900">
                {calendarMonth.toLocaleString("default", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                >
                  <ChevronLeftIcon className="size-4" />
                </button>
                <button
                  onClick={() => {
                    const now = new Date();
                    setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  }}
                  className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-600"
                >
                  Today
                </button>
                <button
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                >
                  <ChevronRightIcon className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pb-2 border-b border-slate-100">
              {CONTENT_PILLARS.map((cp) => (
                <span key={cp.id} className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                  <span className={`size-2 rounded-full ${cp.dot}`} />
                  {cp.label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-400 pb-1">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((day, idx) => {
                if (!day) {
                  return <div key={`empty-${idx}`} className="min-h-24 bg-slate-50/40 rounded-xl" />;
                }
                const dayKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
                const dayPosts = posts.filter((p) => {
                  if (pillarFilter !== "all" && (p.pillar || "other") !== pillarFilter) return false;
                  const pd = new Date(p.scheduledFor || p.createdAt);
                  const pk = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, "0")}-${String(pd.getDate()).padStart(2, "0")}`;
                  return pk === dayKey;
                });
                const isToday = dayKey === new Date().toISOString().slice(0, 10);

                return (
                  <div
                    key={dayKey}
                    onClick={() => {
                      setScheduledDate(dayKey);
                      if (!scheduledTime) setScheduledTime("09:00");
                    }}
                    className={`min-h-24 p-1.5 rounded-xl border transition-colors cursor-pointer flex flex-col gap-1 ${
                      isToday ? "border-red-300 bg-red-50/20" : "border-slate-100 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <span className={`text-[11px] font-medium px-1 ${isToday ? "text-red-600" : "text-slate-500"}`}>
                      {day.getDate()}
                    </span>
                    <div className="space-y-1 overflow-y-auto max-h-20">
                      {dayPosts.map((p) => {
                        const pm = getPillarMeta(p.pillar);
                        return (
                          <button
                            key={p._id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditPost(p);
                            }}
                            className={`w-full text-left text-[10px] px-1.5 py-0.5 rounded border truncate flex items-center gap-1 ${pm.badge}`}
                            title={`[${pm.label} • ${p.status}] ${p.content}`}
                          >
                            <span className={`size-1.5 rounded-full shrink-0 ${pm.dot}`} />
                            <span className="truncate">{p.content}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Media Library Modal */}
      {showMediaLibrary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-slate-900 font-medium">Media Library</h3>
              <button onClick={() => setShowMediaLibrary(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
                <XIcon className="size-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {loadingMedia ? (
                <div className="py-12 text-center text-slate-400 text-sm">Loading media...</div>
              ) : mediaLibrary.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  No media found yet. Upload media or generate AI images first.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {mediaLibrary.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setMediaFile(null);
                        setExistingMediaUrl(item.url);
                        setExistingMediaType(item.type === "video" ? "video" : "image");
                        setShowMediaLibrary(false);
                        toast.success("Media selected!");
                      }}
                      className="group relative rounded-xl overflow-hidden border border-slate-200 hover:border-red-400 bg-slate-50 aspect-square text-left"
                    >
                      {item.type === "video" ? (
                        <video src={item.url} className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.url} alt={item.label || "media"} className="w-full h-full object-cover" />
                      )}
                      <span className="absolute top-2 left-2 text-[10px] px-2 py-0.5 rounded-full bg-slate-900/70 text-white uppercase">
                        {item.source}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Scheduler;
