import { Response } from "express";
import zernio from "../config/zernio.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { AccountTransferOtp } from "../models/AccountTransferOtp.js";
import { AuthRequest } from "../middlewares/authMiddleware.js";

const OTP_TTL_MS = 2 * 60 * 1000; // 2 minutes
const MAX_CONNECTED_ACCOUNTS = 2;

// Helper to ensure user has a Zernio Profile.
const getOrCreateZernioProfile = async (user: any): Promise<string> => {
    try {
        const result = await zernio.profiles.listProfiles();
        const data = result.data as any;
        const profiles: any[] = Array.isArray(data) ? data : data?.profiles || data?.data || [];

        if (profiles.length > 0) {
            const pid = profiles[0]._id || profiles[0].id;
            await User.findByIdAndUpdate(user._id, { zernioProfileId: pid });
            return pid;
        }

        const createResult = await zernio.profiles.createProfile({
            body: { name: `${user.name || user.email}'s workspace` } as any,
        });
        const created = (createResult.data as any)?.profile || createResult.data;

        const pid = created?._id || created?.id;

        if (!pid) {
            throw new Error("Failed to create Zernio profile - no ID returned");
        }

        await User.findByIdAndUpdate(user._id, { zernioProfileId: pid });
        return pid;

    } catch (error: any) {
        console.error("getOrCreateZernioProfile Error:", error?.message || error);
        throw error;
    }
};

// Generate OAuth authorization URL
// GET /api/oauth/:platform/url
export const generateAuthUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { platform } = req.params;

        const connectedCount = await Account.countDocuments({ user: req.user._id, status: "connected" });
        if (connectedCount >= MAX_CONNECTED_ACCOUNTS) {
            res.status(400).json({ message: `Maksimal ${MAX_CONNECTED_ACCOUNTS} akun sosial media yang dapat dihubungkan.` });
            return;
        }

        const profileId = await getOrCreateZernioProfile(req.user);

        const rawOrigin = req.headers.origin || req.headers.referer?.replace(/\/$/, '') || process.env.FRONTEND_URL || "https://ai-generate-social-media-scheduler.vercel.app";
        const parsedOrigin = new URL(rawOrigin).origin;
        const redirectUrl = `${parsedOrigin}/accounts`;

        const result = await zernio.connect.getConnectUrl({
            path: { platform: platform as any },
            query: {
                profileId,
                redirect_url: redirectUrl
            }
        });

        const data = result.data as any;
        let authUrl: string = data.authUrl;
        if (!authUrl) {
            throw new Error(`Zernio returned no authUrl. Full response: ${JSON.stringify(data)}`);
        }

        // Best-effort: if Zernio returns a direct Google OAuth URL, hint the user's login email
        try {
            const parsedAuthUrl = new URL(authUrl);
            if (parsedAuthUrl.hostname.includes("accounts.google.com") && req.user?.email) {
                parsedAuthUrl.searchParams.set("login_hint", req.user.email);
                if (parsedAuthUrl.searchParams.get("prompt") === "select_account") {
                    parsedAuthUrl.searchParams.delete("prompt");
                }
                authUrl = parsedAuthUrl.toString();
            }
        } catch {
            // Keep original authUrl if URL parsing fails
        }

        res.json({ url: authUrl });

    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Sync connected accounts from Zernio into MongoDB
// GET /api/oauth/sync
export const syncAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const targetPlatform = typeof req.query.platform === "string"
            ? req.query.platform.toLowerCase()
            : undefined;

        const profileId = await getOrCreateZernioProfile(req.user);
        const result = await zernio.accounts.listAccounts({
            query: { profileId } as any
        });

        const data = result.data as any;
        const zernioAccounts: any[] = data?.accounts || (Array.isArray(data) ? data : []);
        const supportedPlatforms = ["tiktok", "youtube", "instagram"];
        const syncedAccounts = [];
        const pendingVerifications = [];
        let currentUserCount = await Account.countDocuments({ user: req.user._id, status: "connected" });

        for (const zAccount of zernioAccounts) {
            const zid = zAccount._id || zAccount.id;
            if (!zid) {
                console.warn("Skipping account with no ID:", zAccount);
                continue;
            }
            const rawPlatform = (zAccount.platform || zAccount.type || "").toLowerCase();
            const normalizedPlatform = supportedPlatforms.find((p) => rawPlatform.includes(p));

            if (!normalizedPlatform) {
                console.log(`Skipping unsupported platform: "${rawPlatform}"`);
                continue;
            }

            const handle = zAccount.username || zAccount.name || zAccount.handle || "Unknown";
            const avatarUrl = zAccount.avatarUrl || zAccount.picture || zAccount.profile_image_url;

            // Check if this social account is already linked to another user
            const existingAccount: any = await Account.findOne({
                $or: [
                    { zernioAccountId: zid },
                    { platform: normalizedPlatform, handle }
                ]
            } as any);

            if (existingAccount && existingAccount.user.toString() !== req.user._id.toString()) {
                // Only trigger OTP creation/popup if no specific platform was targeted OR it matches the newly connected platform
                if (!targetPlatform || normalizedPlatform === targetPlatform) {
                    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
                    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

                    const otpDoc = await AccountTransferOtp.findOneAndUpdate(
                        { requestingUser: req.user._id, account: existingAccount._id },
                        {
                            ownerUser: existingAccount.user,
                            requestingUser: req.user._id,
                            account: existingAccount._id,
                            platform: normalizedPlatform,
                            handle,
                            zernioAccountId: zid,
                            avatarUrl,
                            otpCode,
                            expiresAt,
                        },
                        { upsert: true, new: true }
                    );

                    pendingVerifications.push({
                        transferId: otpDoc._id,
                        platform: normalizedPlatform,
                        handle,
                        expiresAt: otpDoc.expiresAt,
                        message: `Akun ${handle} (${normalizedPlatform}) sudah tertaut di akun lain. Masukkan kode OTP dari akun pemilik untuk memverifikasi.`,
                    });
                }
                continue;
            }

            if (!existingAccount && currentUserCount >= MAX_CONNECTED_ACCOUNTS) {
                continue;
            }

            const account = await Account.findOneAndUpdate(
                { zernioAccountId: zid },
                {
                    user: req.user._id,
                    platform: normalizedPlatform,
                    handle,
                    zernioAccountId: zid,
                    status: "connected",
                    avatarUrl,
                },
                { upsert: true, returnDocument: 'after' }
            );
            if (!existingAccount) {
                currentUserCount++;
            }
            syncedAccounts.push(account);
        }

        res.json({ syncedAccounts, pendingVerifications });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get pending OTP requests (incoming for owner to view OTP, outgoing for requester to verify)
// GET /api/oauth/pending-otps
export const getPendingOtps = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const now = new Date();
        const [incomingRequests, outgoingRequests] = await Promise.all([
            AccountTransferOtp.find({ ownerUser: req.user._id, expiresAt: { $gt: now } })
                .populate("requestingUser", "name email")
                .sort({ createdAt: -1 }),
            AccountTransferOtp.find({ requestingUser: req.user._id, expiresAt: { $gt: now } })
                .select("-otpCode")
                .sort({ createdAt: -1 }),
        ]);

        res.json({ incomingRequests, outgoingRequests });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Resend / regenerate a new 2-minute OTP for a pending transfer
// POST /api/oauth/pending-otps/:id/resend
export const resendPendingOtp = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
            let record = await AccountTransferOtp.findOne({
                _id: req.params.id,
                requestingUser: req.user._id,
            });

            // Fallback: if the old OTP document was already cleaned up by TTL, recreate it from platform & handle
            if(!record && req.body?.platform && req.body?.handle) {
                const existingAccount: any = await Account.findOne({
                    platform: req.body.platform,
                    handle: req.body.handle,
                });

        if (existingAccount && existingAccount.user.toString() !== req.user._id.toString()) {
            record = await AccountTransferOtp.findOneAndUpdate(
                { requestingUser: req.user._id, account: existingAccount._id },
                {
                    ownerUser: existingAccount.user,
                    requestingUser: req.user._id,
                    account: existingAccount._id,
                    platform: existingAccount.platform,
                    handle: existingAccount.handle,
                    zernioAccountId: existingAccount.zernioAccountId || "",
                    avatarUrl: existingAccount.avatarUrl,
                    otpCode: Math.floor(100000 + Math.random() * 900000).toString(),
                    expiresAt: new Date(Date.now() + OTP_TTL_MS),
                },
                { upsert: true, new: true }
            );
        }
    }

        if (!record) {
        res.status(404).json({ message: "Permintaan verifikasi tidak ditemukan. Silakan sync ulang akun." });
        return;
    }

    record.otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    record.expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await record.save();

    res.json({
        transferId: record._id,
        message: "Kode OTP baru telah dikirim ke akun pemilik.",
        expiresAt: record.expiresAt,
    });
} catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
}
};

// Verify OTP and transfer/link account to requesting user
// POST /api/oauth/verify-transfer
export const verifyAccountTransfer = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { transferId, otpCode } = req.body;
        if (!transferId || !otpCode) {
            res.status(400).json({ message: "transferId and otpCode are required" });
            return;
        }

        const record = await AccountTransferOtp.findOne({
            _id: transferId,
            requestingUser: req.user._id,
            expiresAt: { $gt: new Date() },
        });

        if (!record) {
            res.status(404).json({ message: "Kode OTP sudah kedaluwarsa atau tidak ditemukan. Klik Kirim ulang kode OTP." });
            return;
        }

        if (record.otpCode !== String(otpCode).trim()) {
            res.status(400).json({ message: "Kode OTP tidak valid" });
            return;
        }

        const connectedCount = await Account.countDocuments({ user: req.user._id, status: "connected" });
        if (connectedCount >= MAX_CONNECTED_ACCOUNTS) {
            res.status(400).json({ message: `Maksimal ${MAX_CONNECTED_ACCOUNTS} akun sosial media yang dapat dihubungkan. Putuskan salah satu akun terlebih dahulu.` });
            return;
        }

        const existingAccount = await Account.findById(record.account);
        if (!existingAccount || existingAccount.user.toString() !== record.ownerUser.toString()) {
            await AccountTransferOtp.deleteMany({ account: record.account });
            res.status(409).json({ message: "Akun sudah berpindah ke pengguna lain. Silakan sync ulang." });
            return;
        }

        const updatedAccount = await Account.findByIdAndUpdate(
            record.account,
            {
                user: req.user._id,
                zernioAccountId: record.zernioAccountId,
                status: "connected",
                ...(record.avatarUrl ? { avatarUrl: record.avatarUrl } : {}),
            },
            { new: true }
        );

        // Invalidate this and any other concurrent pending OTP requests for the same account
        await AccountTransferOtp.deleteMany({ account: record.account });

        res.json({
            message: "Akun berhasil diverifikasi dan ditautkan",
            account: updatedAccount,
        });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Cancel / dismiss a pending OTP request
// DELETE /api/oauth/pending-otps/:id
export const cancelPendingOtp = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const deleted = await AccountTransferOtp.findOneAndDelete({
            _id: req.params.id,
            $or: [{ ownerUser: req.user._id }, { requestingUser: req.user._id }],
        });

        if (!deleted) {
            res.status(404).json({ message: "Pending request not found" });
            return;
        }

        res.json({ message: "Pending verification cancelled" });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};
