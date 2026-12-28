import { useEffect, useState } from "react";
import {
  MessageSquareIcon,
  SendIcon,
  RefreshCwIcon,
  ExternalLinkIcon,
  Loader2Icon,
  CornerDownRightIcon,
  AlertCircleIcon,
} from "lucide-react";
import api from "../api/axios";
import { PLATFORMS } from "../assets/assets";
import toast from "react-hot-toast";

const Messages = () => {
  const [posts, setPosts] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [selectedPost, setSelectedPost] = useState<any>(null);

  const [comments, setComments] = useState<any[]>([]);
  const [repliesByComment, setRepliesByComment] = useState<Record<string, any[]>>({});
  const [loadingRepliesFor, setLoadingRepliesFor] = useState<string | null>(null);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [loadingComments, setLoadingComments] = useState(false);

  // Reply state
  const [replyingToCommentId, setReplyingToCommentId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const countTotalComments = (list: any[], extraReplies: Record<string, any[]> = {}) => {
    let total = 0;
    for (const c of list) {
      total += 1;
      const cid = getCommentId(c);
      const inlineReplies = Array.isArray(c.replies) ? c.replies.length : 0;
      const fetchedReplies = cid && Array.isArray(extraReplies[cid]) ? extraReplies[cid].length : 0;
      total += Math.max(inlineReplies, fetchedReplies);
    }
    return total;
  };

  const syncPostCommentCount = (postId: string, newCount: number) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, commentCount: newCount } : p))
    );
    setSelectedPost((prev: any) =>
      prev && prev.id === postId ? { ...prev, commentCount: newCount } : prev
    );
  };

  const fetchInboxPosts = async (accId = selectedAccountId) => {
    setLoadingPosts(true);
    try {
      const query = accId !== "all" ? `?accountId=${encodeURIComponent(accId)}` : "";
      const { data } = await api.get(`/api/comments/posts${query}`);
      const nextPosts: any[] = data.posts || [];
      setPosts(nextPosts);
      setAccounts(data.accounts || []);
      setWarnings(data.warnings || []);

      if (nextPosts.length > 0) {
        const stillExists = selectedPost && nextPosts.find((p: any) => p.id === selectedPost.id);
        const target = stillExists || nextPosts[0];
        setSelectedPost(target);
        fetchComments(target);

        // Fetch dynamic comment counts for posts that reported 0 or missing count
        Promise.all(
          nextPosts.slice(0, 10).map(async (p) => {
            try {
              const res = await api.get(
                `/api/comments/posts/${encodeURIComponent(p.id)}?accountId=${encodeURIComponent(p.accountId)}`
              );
              const list = res.data?.comments || [];
              const total = countTotalComments(list);
              if (total !== p.commentCount) {
                syncPostCommentCount(p.id, total);
              }
            } catch {
              // ignore individual count fetch errors
            }
          })
        );
      } else {
        setSelectedPost(null);
        setComments([]);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load inbox posts");
    } finally {
      setLoadingPosts(false);
    }
  };

  const fetchComments = async (post: any) => {
    if (!post?.id || !post?.accountId) return;
    setLoadingComments(true);
    try {
      const { data } = await api.get(
        `/api/comments/posts/${encodeURIComponent(post.id)}?accountId=${encodeURIComponent(post.accountId)}`
      );
      const list = data.comments || [];
      setComments(list);
      setRepliesByComment({});
      syncPostCommentCount(post.id, countTotalComments(list));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load comments");
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const fetchRepliesForComment = async (commentId: string) => {
    if (!selectedPost?.id || !selectedPost?.accountId) return;
    setLoadingRepliesFor(commentId);
    try {
      const { data } = await api.get(
        `/api/comments/posts/${encodeURIComponent(selectedPost.id)}?accountId=${encodeURIComponent(
          selectedPost.accountId
        )}&commentId=${encodeURIComponent(commentId)}`
      );
      const fetched = data.comments || [];
      setRepliesByComment((prev) => {
        const next = { ...prev, [commentId]: fetched };
        syncPostCommentCount(selectedPost.id, countTotalComments(comments, next));
        return next;
      });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal memuat balasan");
    } finally {
      setLoadingRepliesFor(null);
    }
  };

  useEffect(() => {
    fetchInboxPosts("all");
  }, []);

  const handleAccountChange = (accId: string) => {
    setSelectedAccountId(accId);
    fetchInboxPosts(accId);
  };

  const handleSelectPost = (post: any) => {
    setSelectedPost(post);
    setReplyingToCommentId(null);
    setReplyText("");
    fetchComments(post);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !replyText.trim()) return;

    const messageToSend = replyText.trim();
    const targetCommentId = replyingToCommentId;

    setSendingReply(true);
    try {
      await api.post(`/api/comments/posts/${encodeURIComponent(selectedPost.id)}/reply`, {
        accountId: selectedPost.accountId,
        message: messageToSend,
        ...(targetCommentId ? { commentId: targetCommentId } : {}),
      });
      toast.success("Balasan terkirim!");
      setReplyText("");
      setReplyingToCommentId(null);

      // Optimistically show the new reply immediately in UI
      const optimisticReply = {
        id: `local-${Date.now()}`,
        author: { name: selectedPost.accountUsername || "You" },
        text: messageToSend,
        createdAt: new Date().toISOString(),
      };

      if (targetCommentId) {
        setRepliesByComment((prev) => {
          const existing = prev[targetCommentId] || [];
          return { ...prev, [targetCommentId]: [...existing, optimisticReply] };
        });
      } else {
        setComments((prev) => [...prev, optimisticReply]);
      }

      syncPostCommentCount(selectedPost.id, (selectedPost.commentCount || 0) + 1);
      // Also refresh from server
      await fetchComments(selectedPost);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal mengirim balasan");
    } finally {
      setSendingReply(false);
    }
  };

  const getCommentId = (c: any) => c.id || c._id || c.commentId;
  const getCommentText = (c: any) => c.text || c.message || c.content || "";
  const getCommentAuthor = (c: any) =>
    c.author?.name || c.author?.username || c.from?.name || c.username || "User";
  const getCommentDate = (c: any) => c.createdAt || c.createdTime || c.timestamp;

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl text-slate-900">Messages & Comments</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor and reply to comments on your social media posts in one place
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedAccountId}
            onChange={(e) => handleAccountChange(e.target.value)}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 outline-none"
          >
            <option value="all">All Connected Accounts</option>
            {accounts.map((acc) => (
              <option key={acc._id} value={acc.zernioAccountId}>
                {acc.handle} ({acc.platform.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            onClick={() => fetchInboxPosts(selectedAccountId)}
            disabled={loadingPosts}
            className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh Comments"
          >
            <RefreshCwIcon className={`size-4 ${loadingPosts ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 space-y-1">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-center gap-2">
              <AlertCircleIcon className="size-3.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Main 2-Column Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 min-h-[520px]">
        {/* Left: Posts List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-800">Posts ({posts.length})</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[600px]">
            {loadingPosts ? (
              <div className="py-16 flex justify-center">
                <Loader2Icon className="size-6 animate-spin text-red-500" />
              </div>
            ) : posts.length === 0 ? (
              <div className="py-16 px-6 text-center text-slate-400 text-sm space-y-2">
                <MessageSquareIcon className="size-8 mx-auto text-slate-300" />
                <p>Belum ada postingan atau komentar yang tersedia.</p>
                <p className="text-xs">Pastikan akun sosial media sudah terhubung di halaman Accounts.</p>
              </div>
            ) : (
              posts.map((post) => {
                const isSelected = selectedPost?.id === post.id;
                const pMeta = PLATFORMS.find((p) => p.id === (post.platform || "").toLowerCase());
                return (
                  <button
                    key={`${post.accountId}-${post.id}`}
                    type="button"
                    onClick={() => handleSelectPost(post)}
                    className={`w-full text-left p-4 flex gap-3 transition-colors ${
                      isSelected ? "bg-red-50/70 border-l-4 border-red-500" : "hover:bg-slate-50"
                    }`}
                  >
                    {post.picture ? (
                      <img
                        src={post.picture}
                        alt="post"
                        className="size-14 rounded-xl object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="size-14 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 text-slate-400">
                        <MessageSquareIcon className="size-5" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
                          {pMeta && <pMeta.icon className="size-3.5 shrink-0" />}
                          {post.accountUsername || post.platform}
                        </span>
                        <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full shrink-0">
                          {post.commentCount ?? 0} komentar
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {post.content || "(No caption)"}
                      </p>
                      {post.createdTime && (
                        <span className="text-[10px] text-slate-400 mt-1 block">
                          {new Date(post.createdTime).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Comments Thread & Reply Box */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          {!selectedPost ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 text-sm">
              <MessageSquareIcon className="size-10 mb-2 text-slate-300" />
              Pilih postingan di sebelah kiri untuk melihat dan membalas komentar
            </div>
          ) : (
            <>
              {/* Selected Post Header */}
              <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-700 mb-1">
                    <span className="uppercase px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                      {selectedPost.platform}
                    </span>
                    <span>{selectedPost.accountUsername}</span>
                  </div>
                  <p className="text-sm text-slate-700 line-clamp-2">{selectedPost.content || "(No caption)"}</p>
                </div>
                {selectedPost.permalink && (
                  <a
                    href={selectedPost.permalink}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
                    title="Lihat postingan asli"
                  >
                    <ExternalLinkIcon className="size-4" />
                  </a>
                )}
              </div>

              {/* Comments List */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[420px]">
                {loadingComments ? (
                  <div className="py-12 flex justify-center">
                    <Loader2Icon className="size-6 animate-spin text-red-500" />
                  </div>
                ) : comments.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm">
                    Belum ada komentar pada postingan ini.
                  </div>
                ) : (
                  comments.map((comment, idx) => {
                    const cid = getCommentId(comment) || String(idx);
                    const author = getCommentAuthor(comment);
                    const text = getCommentText(comment);
                    const date = getCommentDate(comment);
                    const isSelectedForReply = replyingToCommentId === cid;
                    const nestedReplies: any[] =
                      repliesByComment[cid] ||
                      (Array.isArray(comment.replies) ? comment.replies : []);
                    const replyCount = comment.replyCount ?? nestedReplies.length;

                    return (
                      <div
                        key={cid}
                        className={`p-4 rounded-xl border transition-colors ${
                          isSelectedForReply ? "border-red-300 bg-red-50/30" : "border-slate-100 bg-slate-50/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                              {author.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-slate-800">{author}</p>
                              {date && (
                                <p className="text-[10px] text-slate-400">
                                  {new Date(date).toLocaleString()}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setReplyingToCommentId(isSelectedForReply ? null : cid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-[11px] font-medium transition-colors"
                          >
                            <CornerDownRightIcon className="size-3" />
                            Balas
                          </button>
                        </div>

                        <p className="text-sm text-slate-700 mt-2.5 whitespace-pre-wrap">{text}</p>

                        {/* Load replies button if platform indicates replies exist but didn't inline them */}
                        {replyCount > 0 && nestedReplies.length === 0 && (
                          <button
                            type="button"
                            onClick={() => fetchRepliesForComment(cid)}
                            disabled={loadingRepliesFor === cid}
                            className="mt-2 text-xs text-red-500 hover:text-red-600 font-medium inline-flex items-center gap-1"
                          >
                            {loadingRepliesFor === cid ? "Memuat balasan..." : `Lihat ${replyCount} balasan`}
                          </button>
                        )}

                        {/* Nested Replies UI */}
                        {nestedReplies.length > 0 && (
                          <div className="mt-3 pl-4 border-l-2 border-slate-200 space-y-2.5">
                            {nestedReplies.map((rep: any, rIdx: number) => {
                              const rid = getCommentId(rep) || `${cid}-rep-${rIdx}`;
                              const rAuthor = getCommentAuthor(rep);
                              const rText = getCommentText(rep);
                              const rDate = getCommentDate(rep);

                              return (
                                <div key={rid} className="bg-white border border-slate-100 rounded-lg p-3">
                                  <div className="flex items-center gap-2">
                                    <div className="size-6 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-[10px] font-semibold shrink-0">
                                      {rAuthor.charAt(0).toUpperCase()}
                                    </div>
                                    <span className="text-xs font-semibold text-slate-800">{rAuthor}</span>
                                    {rDate && (
                                      <span className="text-[10px] text-slate-400">
                                        {new Date(rDate).toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-700 mt-1.5 whitespace-pre-wrap">{rText}</p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Form */}
              <form onSubmit={handleSendReply} className="p-4 border-t border-slate-100 bg-slate-50/40 space-y-2.5">
                {replyingToCommentId && (
                  <div className="flex items-center justify-between text-xs text-red-600 bg-red-50 px-3 py-1.5 rounded-lg">
                    <span>Membalas komentar terpilih</span>
                    <button
                      type="button"
                      onClick={() => setReplyingToCommentId(null)}
                      className="underline font-medium"
                    >
                      Batal (komentar umum)
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      replyingToCommentId
                        ? "Tulis balasan komentar..."
                        : "Tulis komentar baru di postingan ini..."
                    }
                    className="flex-1 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:border-red-300"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="px-4 py-2.5 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium flex items-center gap-1.5 transition-colors"
                  >
                    {sendingReply ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <SendIcon className="size-4" />
                    )}
                    Kirim
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Messages;
