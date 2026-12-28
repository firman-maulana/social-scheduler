import { useState, useEffect } from "react"
import { PLATFORMS } from "../assets/assets";
import { ArrowRightIcon, HistoryIcon, Loader2Icon, Wand2Icon, XIcon, CalendarIcon, ClockIcon, TimerIcon, SparklesIcon } from "lucide-react";
import toast from "react-hot-toast";
import api from "../api/axios";

type VariantTab = "general" | "tiktok" | "youtube" | "instagram";

const AIComposer = () => {

  const [prompt, setPrompt] = useState("");
  const [tone, setTone] = useState("Professional");
  const [generateImage, setGenerateImage] = useState(true);
  const [loading, setLoading] = useState(false);
  const [generations, setGenerations] = useState<any[]>([]);

  // Scheduling & Editing state
  const [activeScheduler, setActiveScheduler] = useState<any>(null);
  const [activeVariantTab, setActiveVariantTab] = useState<VariantTab>("general");
  const [editedTitle, setEditedTitle] = useState("");
  const [editedContent, setEditedContent] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [scheduling, setScheduling] = useState(false);

  const fetchGenerations = async () => {
    try {
      const { data } = await api.get("api/posts/generations");
      setGenerations(data);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message);
    }
  };

  useEffect(() => {
    fetchGenerations();
  }, []);

  const openSchedulerModal = (gen: any) => {
    setActiveScheduler(gen);
    setActiveVariantTab("general");
    setEditedContent(gen.content || "");
    setEditedTitle(gen.platformVariants?.youtube?.title || "");
  };

  const handleSwitchVariant = (tab: VariantTab) => {
    setActiveVariantTab(tab);
    if (!activeScheduler) return;

    if (tab === "general") {
      setEditedContent(activeScheduler.content || "");
      setEditedTitle("");
    } else if (tab === "tiktok" && activeScheduler.platformVariants?.tiktok) {
      const tt = activeScheduler.platformVariants.tiktok;
      const tags = (tt.hashtags || []).map((t: string) => (t.startsWith("#") ? t : `#${t}`)).join(" ");
      setEditedContent(`${tt.hook ? tt.hook + "\n\n" : ""}${tt.caption || ""}${tags ? "\n\n" + tags : ""}`.trim());
      setEditedTitle("");
      if (!selectedPlatforms.includes("tiktok")) {
        setSelectedPlatforms((prev) => [...prev, "tiktok"]);
      }
    } else if (tab === "youtube" && activeScheduler.platformVariants?.youtube) {
      const yt = activeScheduler.platformVariants.youtube;
      const tags = (yt.tags || []).map((t: string) => (t.startsWith("#") ? t : `#${t}`)).join(" ");
      setEditedTitle(yt.title || "");
      setEditedContent(`${yt.description || ""}${tags ? "\n\n" + tags : ""}`.trim());
      if (!selectedPlatforms.includes("youtube")) {
        setSelectedPlatforms((prev) => [...prev, "youtube"]);
      }
    } else if (tab === "instagram" && activeScheduler.platformVariants?.instagram) {
      const ig = activeScheduler.platformVariants.instagram;
      const tags = (ig.hashtags || []).map((t: string) => (t.startsWith("#") ? t : `#${t}`)).join(" ");
      setEditedTitle("");
      setEditedContent(`${ig.caption || ""}${tags ? "\n\n" + tags : ""}`.trim());
      if (!selectedPlatforms.includes("instagram")) {
        setSelectedPlatforms((prev) => [...prev, "instagram"]);
      }
    }
  };

  const handleGenerate = async () => {
    if (!prompt) {
      toast.error("Please enter a prompt");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/api/posts/generate", { prompt, tone, generateImage });
      setGenerations([data, ...generations]);
      openSchedulerModal(data);
      toast.success("Content generated!");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSchedule = async (status: "scheduled" | "draft" = "scheduled") => {
    if (!activeScheduler) return;
    if (!editedContent.trim()) {
      toast.error("Content cannot be empty");
      return;
    }
    if (selectedPlatforms.length === 0) {
      toast.error("Select at least one platform");
      return;
    }
    if (status === "scheduled" && (!scheduledDate || !scheduledTime)) {
      toast.error("Select date and time");
      return;
    }

    const scheduledFor = scheduledDate && scheduledTime
      ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
      : new Date().toISOString();

    setScheduling(true);
    try {
      await api.post("/api/posts", {
        content: editedContent,
        ...(editedTitle ? { title: editedTitle } : {}),
        mediaUrl: activeScheduler.mediaUrl,
        mediaType: activeScheduler.mediaType,
        platforms: selectedPlatforms,
        scheduledFor,
        status,
      });
      toast.success(status === "draft" ? "Saved as draft!" : "AI Post scheduled!");
      setActiveScheduler(null);
      setSelectedPlatforms([]);
      setScheduledDate("");
      setScheduledTime("");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to schedule");
    } finally {
      setScheduling(false);
    }
  };

  const tones = ["Professional", "Creative", "Funny", "Minimalist", "Excited"];

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20 animate-in fade-in duration-700">
      {/* Input Section */}
      <div className="space-y-6 text-center mt-10">
        <h1 className="text-3xl text-slate-700 tracking-tight">What should we create today?</h1>
        <p className="text-sm text-slate-500">AI will generate general copy plus tailored adaptations for TikTok and YouTube.</p>
        <div className="relative group mt-8">
          <textarea
            className="w-full px-6 py-6 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 outline-none focus:border-slate-400 transition resize-none h-40"
            placeholder="Share your idea... (e.g. A post about the launch of our new eco-friendly coffee beans)"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="absolute bottom-4 right-2.5 flex items-center gap-3 text-sm">

            <button onClick={() => setGenerateImage(!generateImage)} className="flex items-center gap-3 bg-red-50 py-2 px-3 rounded-lg">
              <span>AI Image</span>
              <div className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none ${generateImage ? "bg-red-500" : "bg-slate-200"}`}>
                <span className={`pointer-events-none size-4 transform translate-y-0.5 rounded-full bg-white transition ${generateImage ? "translate-x-4.5" : "translate-x-0.5"}`} />
              </div>
            </button>

            <button onClick={handleGenerate} disabled={loading} className="bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-2 px-4 py-2 rounded-lg">
              {loading ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  Generate
                  <ArrowRightIcon className="size-4" />
                </>
              )}
            </button>

          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {tones.map((t) => (
            <button key={t} onClick={() => setTone(t)} className={`px-4 py-1.5 rounded-full text-sm transition-all border ${tone === t ? "bg-red-500 border-red-500 text-white" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* AI Generated Posts */}
      <div className="space-y-6 pt-12 border-t border-slate-100">
        <div className="flex items-center justify-between text-slate-600">
          <div className="flex items-center gap-2">
            <HistoryIcon className="size-5" />
            <h2 className="text-xl">Recent Generations</h2>
          </div>
          <span className="text-sm text-slate-500 bg-slate-50 px-2">{generations.length} total</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {generations.map((gen) => (
            <div key={gen._id} className="group bg-white rounded-2xl border border-slate-100 p-5 hover:border-red-200 transition-all relative overflow-hidden">
              <div className="flex flex-col h-full space-y-4">

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400 uppercase tracking-widest">
                    {new Date(gen.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {gen.platformVariants && (
                      <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                        <SparklesIcon className="size-2.5" /> Adapted
                      </span>
                    )}
                    <span className="text-xs text-red-500 bg-red-50 px-2 py-0.5 rounded-md">
                      {gen.tone}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed flex-1">{gen.content}</p>

                {gen.mediaUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-50 bg-slate-50">
                    <img src={gen.mediaUrl} alt="Gen" className="w-full aspect-video object-cover opacity-90 group-hover:opacity-100 transition-opacity" />
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button onClick={() => openSchedulerModal(gen)} className="flex-1 bg-slate-100 hover:bg-red-500 hover:text-white text-slate-600 text-xs py-2.5 rounded-lg transition-all">
                    Edit & Schedule
                  </button>
                </div>
              </div>
            </div>
          ))}

          {generations.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-2">
              <div className="size-12 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto text-slate-300">
                <Wand2Icon className="size-6" />
              </div>
              <p className="text-slate-400 text-sm">No content generated yet. Try generating some content using the AI.</p>
            </div>
          )}
        </div>
      </div>

      {/* Scheduler & Editor Modal */}
      {activeScheduler && (
        <div className="fixed inset-0 min-h-screen z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">

            <div className="flex items-center justify-between px-8 py-4 border-b border-slate-100 bg-slate-50/30">
              <h3 className="text-slate-900 font-medium">Edit & Schedule Generation</h3>
              <button onClick={() => setActiveScheduler(null)} className="p-2 rounded-full hover:bg-slate-100 text-slate-400 transition-colors">
                <XIcon className="size-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-4">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 block mb-1">Original Prompt</span>
                <p className="text-slate-700 text-xs leading-relaxed">{activeScheduler.prompt}</p>
              </div>

              {/* Platform-Specific Adaptation Tabs */}
              {activeScheduler.platformVariants && (
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <span className="text-xs text-slate-400 mr-1">Adaptation:</span>
                  {(["general", "tiktok", "youtube", "instagram"] as VariantTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => handleSwitchVariant(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                        activeVariantTab === tab
                          ? "bg-red-500 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {tab === "general" ? "General" : tab === "tiktok" ? "TikTok Hook & Caption" : tab === "youtube" ? "YouTube Title & Desc" : "Instagram Caption"}
                    </button>
                  ))}
                </div>
              )}

              {/* Editable Title (for YouTube) */}
              {activeVariantTab === "youtube" && (
                <div>
                  <label className="block text-xs text-slate-500 uppercase mb-1.5">YouTube Video Title</label>
                  <input
                    type="text"
                    value={editedTitle}
                    onChange={(e) => setEditedTitle(e.target.value)}
                    placeholder="Enter YouTube title..."
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 text-sm outline-none focus:border-red-400"
                  />
                </div>
              )}

              {/* Editable AI Content */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-slate-500 uppercase">Post Content (Editable)</label>
                  <span className="text-xs text-slate-400">{editedContent.length} chars</span>
                </div>
                <textarea
                  rows={6}
                  value={editedContent}
                  onChange={(e) => setEditedContent(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-900 text-sm leading-relaxed outline-none focus:border-red-400 resize-y"
                />
              </div>

              {activeScheduler.mediaUrl && (
                <img
                  src={activeScheduler.mediaUrl}
                  alt="preview"
                  className="w-full aspect-video object-cover rounded-xl border border-slate-200 shadow-sm"
                />
              )}
            </div>

            <div className="p-6 sm:p-8 bg-slate-50/50 border-t border-slate-100 space-y-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-600 uppercase tracking-widest mb-2.5">Select Channels</label>
                  <div className="flex flex-wrap gap-2">
                    {PLATFORMS.map((p) => {
                      const active = selectedPlatforms.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPlatforms((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-all ${active ? "bg-red-500 text-white border-red-500" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"}`}
                        >
                          <p.icon className="size-4" />
                          <span>{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="relative">
                    <CalendarIcon className="size-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="date" className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-lg text-slate-900 text-sm focus:outline-none" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
                  </div>
                  <div className="relative">
                    <ClockIcon className="size-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="time" className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-lg text-slate-900 text-sm focus:outline-none" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={scheduling}
                  onClick={() => handleSchedule("draft")}
                  className="px-5 py-3 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-sm font-medium transition"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={scheduling}
                  onClick={() => handleSchedule("scheduled")}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg bg-red-500 text-white hover:bg-red-600 text-sm font-medium transition"
                >
                  {scheduling ? <Loader2Icon className="size-4 animate-spin" /> : <TimerIcon className="size-4" />}
                  Schedule Post
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default AIComposer;
