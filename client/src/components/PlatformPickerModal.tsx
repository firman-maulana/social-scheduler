import { XIcon, CheckCircleIcon, ExternalLinkIcon, LockIcon } from "lucide-react";
import { PLATFORMS } from "../assets/assets";

interface PlatformPickerModalProps {
    connectedIds: string[];
    connecting: string | null;
    onClose: () => void;
    onConnect: (platformId: string) => void;
}

const MAX_CONNECTED_ACCOUNTS = 2;

const PlatformPickerModal = ({ connectedIds, connecting, onClose, onConnect }:
    PlatformPickerModalProps) => {

    const limitReached = connectedIds.length >= MAX_CONNECTED_ACCOUNTS;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 shadow">
                    <h3 className="text-slate-700">Choose a Platform</h3>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors">
                        <XIcon className="size-4" />
                    </button>
                </div>

                {/* Platform list */}
                <div className="p-6 flex flex-col gap-2">
                    {PLATFORMS.map((p) => {
                        const isConnected = connectedIds.includes(p.id);
                        const isConnecting = connecting === p.id;
                        const isDisabled = isConnected || isConnecting || (!isConnected && limitReached);
                        return (
                            <button key={p.id}
                                disabled={isDisabled}
                                onClick={() => onConnect(p.id)}
                                className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${isConnected
                                        ? "border-red-200 bg-red-50 cursor-default"
                                        : limitReached
                                            ? "border-slate-200 bg-slate-100/70 opacity-60 cursor-not-allowed"
                                            : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
                                    } ${isConnecting && "opacity-60"}`}>

                                {/* Icon */}
                                <div className="p-2">
                                    <p.icon className={`size-5 ${isConnected ? "text-red-600" : "text-slate-500"}`} />
                                </div>

                                {/* Label */}
                                <div className="flex-1 min-w-0">
                                    <div className={`text-sm ${isConnected ? "text-red-700" : "text-slate-800"}`}>
                                        {p.name}
                                    </div>
                                    <div className="text-xs text-slate-500 truncate">
                                        {isConnected
                                            ? "Already connected"
                                            : limitReached
                                                ? "Maksimal 2 akun terhubung"
                                                : p.description}
                                    </div>
                                </div>

                                {/* Status */}
                                {isConnected && <CheckCircleIcon className="size-4 text-red-500 shrink-0" />}
                                {!isConnected && limitReached && <LockIcon className="size-3.5 text-slate-400 shrink-0" />}
                                {isConnecting && <div className="size-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin shrink-0" />}
                                {!isConnected && !limitReached && !isConnecting && <ExternalLinkIcon className="size-3.5 text-slate-400 shrink-0" />}

                            </button>
                        )
                    })}
                </div>

            </div>
        </div>
    )
}

export default PlatformPickerModal
