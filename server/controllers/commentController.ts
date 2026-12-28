import { Response } from "express";
import { AuthRequest } from "../middlewares/authMiddleware.js";
import { Account } from "../models/Account.js";
import { ActivityLog } from "../models/ActivityLog.js";
import zernio from "../config/zernio.js";

// List posts that have inbox comments for the user's connected accounts
// GET /api/comments/posts
export const getInboxPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const accounts = await Account.find({
            user: req.user._id,
            status: "connected",
            zernioAccountId: { $exists: true, $ne: "" },
        });

        if (accounts.length === 0) {
            res.json({ posts: [], accounts: [] });
            return;
        }

        const filterAccountId = typeof req.query.accountId === "string" ? req.query.accountId : undefined;
        const targetAccounts = filterAccountId
            ? accounts.filter((a) => a.zernioAccountId === filterAccountId)
            : accounts;

        const allPosts: any[] = [];
        const errors: string[] = [];

        for (const acc of targetAccounts) {
            try {
                const response = await zernio.comments.listInboxComments({
                    query: {
                        accountId: acc.zernioAccountId!,
                        platform: acc.platform as any,
                        limit: 25,
                        sortBy: "date",
                    },
                });
                const items = (response.data as any)?.data || [];
                for (const item of items) {
                    const count =
                        item.commentCount ??
                        item.commentsCount ??
                        item.totalComments ??
                        (Array.isArray(item.comments) ? item.comments.length : 0);

                    allPosts.push({
                        ...item,
                        commentCount: Number(count) || 0,
                        accountId: item.accountId || acc.zernioAccountId,
                        platform: item.platform || acc.platform,
                        accountUsername: item.accountUsername || acc.handle,
                    });
                }
            } catch (err: any) {
                const msg = err?.response?.data?.message || err?.message || `Failed to load ${acc.platform} comments`;
                errors.push(`${acc.handle} (${acc.platform}): ${msg}`);
            }
        }

        allPosts.sort(
            (a, b) =>
                new Date(b.createdTime || 0).getTime() - new Date(a.createdTime || 0).getTime()
        );

        res.json({
            posts: allPosts,
            accounts,
            ...(errors.length > 0 ? { warnings: errors } : {}),
        });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get comments (or replies for a specific commentId) for a post
// GET /api/comments/posts/:postId
export const getPostComments = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const postId = String(req.params.postId);
        const accountId = typeof req.query.accountId === "string" ? req.query.accountId : "";
        const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
        const commentId = typeof req.query.commentId === "string" ? req.query.commentId : undefined;

        if (!accountId) {
            res.status(400).json({ message: "accountId query parameter is required" });
            return;
        }

        const account = await Account.findOne({
            user: req.user._id,
            zernioAccountId: accountId,
        });

        if (!account) {
            res.status(403).json({ message: "Account not found or not authorized" });
            return;
        }

        const response = await zernio.comments.getInboxPostComments({
            path: { postId },
            query: {
                accountId,
                limit: 50,
                ...(cursor ? { cursor } : {}),
                ...(commentId ? { commentId } : {}),
            },
        });

        res.json(response.data || { comments: [], pagination: {} });
    } catch (error: any) {
        res.status(error?.response?.status || 500).json({
            message: error?.response?.data?.message || error?.message || "Failed to fetch comments",
        });
    }
};

// Reply to a post or specific comment
// POST /api/comments/posts/:postId/reply
export const replyToComment = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const postId = String(req.params.postId);
        const { accountId, message, commentId } = req.body;

        if (!accountId || !message?.trim()) {
            res.status(400).json({ message: "accountId and message are required" });
            return;
        }

        const account = await Account.findOne({
            user: req.user._id,
            zernioAccountId: accountId,
        });

        if (!account) {
            res.status(403).json({ message: "Account not found or not authorized" });
            return;
        }

        const response = await zernio.comments.replyToInboxPost({
            path: { postId },
            body: {
                accountId,
                message: message.trim(),
                ...(commentId ? { commentId } : {}),
            },
        });

        await ActivityLog.create({
            user: req.user._id,
            actionType: "POST_PUBLISHED",
            description: `Replied to comment on ${account.platform.toUpperCase()} (${account.handle})`,
            platform: account.platform,
        });

        res.json({
            success: true,
            reply: response.data,
        });
    } catch (error: any) {
        res.status(error?.response?.status || 500).json({
            message: error?.response?.data?.message || error?.message || "Failed to send reply",
        });
    }
};
