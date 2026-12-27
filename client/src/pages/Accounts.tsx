import { useEffect, useState, useRef, useMemo } from 'react';
import { PlusIcon, ShieldCheckIcon, KeyRoundIcon, CopyIcon, XIcon } from 'lucide-react';
import AccountList from '../components/AccountList';
import { PLATFORMS } from '../assets/assets';
import PlatformPickerModal from '../components/PlatformPickerModal';
import toast from 'react-hot-toast';
import api from '../api/axios';

const Accounts = () => {

  const [accounts, setAccounts] = useState<any[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);

  // In-App OTP verification state
  const [incomingOtps, setIncomingOtps] = useState<any[]>([]);
  const [outgoingOtps, setOutgoingOtps] = useState<any[]>([]);
  const [activeTransfer, setActiveTransfer] = useState<any>(null);
  const [otpInput, setOtpInput] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const prevIncomingCountRef = useRef(0);

  const activeIncomingOtps = useMemo(
    () => incomingOtps.filter((req) => new Date(req.expiresAt).getTime() > now),
    [incomingOtps, now]
  );

  const activeOutgoingOtps = useMemo(
    () => outgoingOtps.filter((req) => new Date(req.expiresAt).getTime() > now),
    [outgoingOtps, now]
  );

  const fetchPendingOtps = async () => {
    try {
      const { data } = await api.get("/api/oauth/pending-otps");
      const nextIncoming = data.incomingRequests || [];
      setIncomingOtps(nextIncoming);
      setOutgoingOtps(data.outgoingRequests || []);

      // If an incoming OTP request disappeared (verified/cancelled/expired), refresh accounts list automatically
      if (prevIncomingCountRef.current > 0 && nextIncoming.length < prevIncomingCountRef.current) {
        const accRes = await api.get("/api/accounts");
        setAccounts(accRes.data);
      }
      prevIncomingCountRef.current = nextIncoming.length;
    } catch (error) {
      console.error("Failed to fetch pending OTPs", error);
    }
  };

  const fetchAccounts = async (isSync = false, platform?: string | null, successMsg?: string) => {
    try {
      if (isSync) {
        const label = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : "Social Media";
        toast.loading(`Syncing ${label} account...`, { id: "sync" });
        const syncUrl = platform ? `/api/oauth/sync?platform=${encodeURIComponent(platform)}` : "/api/oauth/sync";
        const syncRes = await api.get(syncUrl);
        const pending = syncRes.data?.pendingVerifications || [];
        if (pending.length > 0) {
          toast.error("Akun sudah tertaut di akun lain. Diperlukan verifikasi OTP.", { id: "sync" });
          setActiveTransfer(pending[0]);
        } else {
          toast.success(successMsg || "Accounts synced!", { id: "sync" });
        }
      }

      const { data } = await api.get("/api/accounts");
      setAccounts(data);
      await fetchPendingOtps();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "Failed to load accounts", { id: "sync" });
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connectedPlatform = params.get("connected");
    const connectedUsername = params.get("username");
    const syncNeeded = params.get("sync") === "true";
    const errorMsg = params.get("error");

    window.history.replaceState({}, document.title, window.location.pathname);

    if (connectedPlatform) {
      const label = connectedPlatform.charAt(0).toUpperCase() + connectedPlatform.slice(1);
      const handle = connectedUsername ? ` (@${connectedUsername})` : "";
      fetchAccounts(true, connectedPlatform, `${label}${handle} connected!`);
    } else if (errorMsg) {
      toast.error(`Connection failed: ${decodeURIComponent(errorMsg)}`);
      fetchAccounts();
    } else if (syncNeeded) {
      fetchAccounts(true, null, "Accounts synced!");
    } else {
      fetchAccounts();
    }
  }, []);

  // Poll pending OTPs so OTP UI disappears automatically when verified
  useEffect(() => {
    const intervalMs = activeIncomingOtps.length > 0 || activeOutgoingOtps.length > 0 ? 3000 : 10000;
    const interval = setInterval(() => {
      fetchPendingOtps();
    }, intervalMs);
    return () => clearInterval(interval);
  }, [activeIncomingOtps.length, activeOutgoingOtps.length]);

  // 1-second timer so expired OTPs disappear from UI immediately after 1 minute
  useEffect(() => {
    if (incomingOtps.length === 0 && outgoingOtps.length === 0 && !activeTransfer) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [incomingOtps.length, outgoingOtps.length, activeTransfer]);

  const handleConnect = async (platformId: string) => {
    setConnecting(platformId);
    try {
      const { data } = await api.get(`/api/oauth/${platformId}/url`);
      window.location.href = data.url;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || `Failed to connect ${platformId}`);
      setConnecting(null);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    try {
      await api.delete(`/api/accounts/${accountId}`);
      toast.success("Account disconnected");
      await fetchAccounts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "Failed to disconnect account");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTransfer || !otpInput.trim()) return;
    setVerifyingOtp(true);
    try {
      const transferId = activeTransfer.transferId || activeTransfer._id;
      await api.post("/api/oauth/verify-transfer", { transferId, otpCode: otpInput.trim() });
      toast.success("Akun berhasil diverifikasi dan ditautkan!");
      setActiveTransfer(null);
      setOtpInput("");
      await fetchAccounts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Kode OTP tidak valid");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async (transferObj: any) => {
    const transferId = transferObj?.transferId || transferObj?._id;
    if (!transferId) return;
    setResendingOtp(true);
    try {
      const { data } = await api.post(`/api/oauth/pending-otps/${transferId}/resend`, {
        platform: transferObj.platform,
        handle: transferObj.handle,
      });
      toast.success(data?.message || "Kode OTP baru telah dikirim!");
      if (activeTransfer && (activeTransfer.transferId === transferId || activeTransfer._id === transferId)) {
        setActiveTransfer({
          ...activeTransfer,
          transferId: data.transferId || transferId,
          expiresAt: data.expiresAt,
        });
      }
      setOtpInput("");
      await fetchPendingOtps();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal mengirim ulang kode OTP");
    } finally {
      setResendingOtp(false);
    }
  };

  const handleCancelOtp = async (id: string) => {
    try {
      await api.delete(`/api/oauth/pending-otps/${id}`);
      toast.success("Permintaan verifikasi dibatalkan");
      await fetchPendingOtps();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Gagal membatalkan");
    }
  };

  const getRemainingSeconds = (expiresAt?: string) => {
    if (!expiresAt) return 0;
    return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  };

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const connectedIds = accounts.map((a) => a.platform);

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
        <div>
          <h2 className="text-xl text-slate-900">Connected Accounts</h2>
          <p className="text-slate-500 text-sm mt-0.5">{accounts.length} of {PLATFORMS.length} platforms connected</p>
        </div>
        <button onClick={() => setShowPlatformPicker(true)} className="flex items-center gap-2 px-5 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-full font-medium transition-all w-full sm:w-auto justify-center">
          <PlusIcon className="size-4" /> Connect Account
        </button>
      </div>

      {/* Incoming OTP requests (shown on owner's logged-in account, auto-hides after 1 min or when verified) */}
      {activeIncomingOtps.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-medium text-sm">
            <KeyRoundIcon className="size-4 text-amber-600" />
            Permintaan Verifikasi OTP Akun Tertaut
          </div>
          <p className="text-xs text-amber-700">
            Pengguna lain mencoba menghubungkan akun sosial media yang saat ini tertaut di akun Anda. Kode OTP berlaku selama 2 menit dan akan hilang otomatis setelah diverifikasi atau kedaluwarsa.
          </p>
          <div className="space-y-2">
            {activeIncomingOtps.map((req) => {
              const secs = getRemainingSeconds(req.expiresAt);
              return (
                <div key={req._id} className="bg-white border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {req.handle} <span className="uppercase text-xs text-slate-500">({req.platform})</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Diminta oleh: {req.requestingUser?.name || "User"} ({req.requestingUser?.email}) • <span className="text-amber-700 font-mono font-medium">{formatCountdown(secs)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="px-3 py-1.5 bg-slate-100 rounded-lg font-mono text-base font-bold tracking-widest text-slate-900">
                      {req.otpCode}
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(req.otpCode);
                        toast.success("Kode OTP disalin!");
                      }}
                      className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                      title="Salin OTP"
                    >
                      <CopyIcon className="size-4" />
                    </button>
                    <button
                      onClick={() => handleCancelOtp(req._id)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Tolak / Batalkan"
                    >
                      <XIcon className="size-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Outgoing OTP requests (shown on requesting user's account) */}
      {activeOutgoingOtps.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-blue-900 font-medium text-sm">
            <ShieldCheckIcon className="size-4 text-blue-600" />
            Menunggu Verifikasi OTP
          </div>
          <div className="space-y-2">
            {activeOutgoingOtps.map((req) => {
              const secs = getRemainingSeconds(req.expiresAt);
              return (
                <div key={req._id} className="bg-white border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {req.handle} <span className="uppercase text-xs text-slate-500">({req.platform})</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Masukkan kode OTP dari akun pemilik <span className="font-mono font-medium">({formatCountdown(secs)})</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTransfer(req)}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors"
                    >
                      Input Kode OTP
                    </button>
                    <button
                      onClick={() => handleCancelOtp(req._id)}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <XIcon className="size-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Platform picker modal */}
      {showPlatformPicker && (
        <PlatformPickerModal
          connectedIds={connectedIds}
          connecting={connecting}
          onClose={() => setShowPlatformPicker(false)}
          onConnect={handleConnect}
        />
      )}

      {/* OTP Verification Modal */}
      {activeTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="size-5 text-red-500" />
                <h3 className="text-slate-900 font-medium">Verifikasi Kepemilikan Akun</h3>
              </div>
              <button onClick={() => setActiveTransfer(null)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
                <XIcon className="size-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyOtp} className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Akun <span className="font-semibold text-slate-900">{activeTransfer.handle}</span> ({activeTransfer.platform}) sudah tertaut pada akun pengguna lain.
                Masukkan 6-digit kode OTP yang muncul pada akun pemilik sebelumnya.
              </p>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs text-slate-500 uppercase">Kode OTP (6 Digit)</label>
                  {getRemainingSeconds(activeTransfer.expiresAt) > 0 ? (
                    <span className="text-xs font-mono font-medium text-amber-600">
                      {formatCountdown(getRemainingSeconds(activeTransfer.expiresAt))}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={resendingOtp}
                      onClick={() => handleResendOtp(activeTransfer)}
                      className="text-xs font-medium text-red-500 hover:text-red-600 disabled:opacity-50"
                    >
                      {resendingOtp ? "Mengirim ulang..." : "Kirim ulang kode OTP"}
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-xl tracking-[0.4em] text-slate-900 outline-none focus:border-red-400"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTransfer(null)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50"
                >
                  Nanti Saja
                </button>
                <button
                  type="submit"
                  disabled={verifyingOtp || otpInput.length < 6}
                  className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
                >
                  {verifyingOtp ? "Memverifikasi..." : "Verifikasi & Tautkan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connected accounts list */}
      <AccountList accounts={accounts} onDisconnect={handleDisconnect} />

    </div>
  );
};

export default Accounts;
