import { Response } from "express";
import { AuthRequest } from "../middlewares/authMiddleware.js";
import { GoogleGenAI } from "@google/genai";
import axios from "axios";
import { cloudinary } from "../config/cloudinary.js";
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";
import { publishSinglePost } from "../services/schedulerService.js";

// Helper to poll Leonardo.ai
const pollLeonardoJob = async (generationId: string, apikey: string): Promise<string> => {
    const maxRetries = 20;
    const delay = 5000;

    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await axios.get(`https://cloud.leonardo.ai/api/rest/v1/generations/${generationId}`, {
                headers: {
                    accept: "application/json",
                    authorization: `Bearer ${apikey}`
                }
            });

            const generation = response.data.generations_by_pk;
            if (generation?.status === "COMPLETE") {
                if (generation.generated_images && generation.generated_images.length > 0) {
                    return generation.generated_images[0].url;
                }
                throw new Error("Generation complete but no images found.");
            }
            if (generation?.status === "FAILED") {
                throw new Error("Leonardo.ai generation failed.");
            }
        } catch (err: any) {
            console.error("Polling error:", err?.response?.data || err.message);
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
    }
    throw new Error("Leonardo.ai generation timed out.");
};

// Generate post with platform-specific adaptations
// POST /api/posts/generate
export const generatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { prompt, tone, generateImage } = req.body;

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            res.status(400).json({ message: "Gemini API Key is missing. Please add it to your server/.env file." });
            return;
        }

        const ai = new GoogleGenAI({ apiKey });

        const textResponse = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Generate a social media post based on this prompt: "${prompt}".
Tone: ${tone}.
Include relevant hashtags.
Format the response strictly as valid JSON with these exact fields:
{
  "content": "general engaging social post with hashtags",
  "imagePrompt": "highly descriptive prompt for an image generator that complements the post",
  "platformVariants": {
    "tiktok": {
      "hook": "short punchy 1-sentence opening hook for TikTok",
      "caption": "engaging TikTok caption",
      "hashtags": ["tag1", "tag2", "tag3"]
    },
    "youtube": {
      "title": "compelling SEO-friendly YouTube video/Shorts title (max 90 chars)",
      "description": "detailed YouTube description with call-to-action",
      "tags": ["tag1", "tag2", "tag3"]
    },
    "instagram": {
      "caption": "engaging Instagram caption with line breaks and call-to-action",
      "hashtags": ["tag1", "tag2", "tag3"]
    }
  }
}`,
        });

        let content = "";
        let imagePrompt = prompt;
        let platformVariants: any = undefined;

        try {
            const rawText = textResponse.text || "";
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            const data = jsonMatch ? JSON.parse(jsonMatch[0]) : { content: rawText, imagePrompt: prompt };
            content = data.content || rawText;
            imagePrompt = data.imagePrompt || prompt;
            if (data.platformVariants) {
                platformVariants = data.platformVariants;
            }
        } catch (e) {
            content = textResponse.text || "";
        }

        let mediaUrl = "";
        if (generateImage) {
            try {
                const leonardoKey = process.env.LEONARDO_API_KEY;
                if (leonardoKey) {
                    const leoResponse = await axios.post(
                        "https://cloud.leonardo.ai/api/rest/v1/generations",
                        {
                            public: false,
                            model: "gpt-image-2",
                            parameters: {
                                quality: "LOW",
                                prompt: imagePrompt,
                                quantity: 1,
                                width: 1024,
                                height: 1024,
                                prompt_enhance: "OFF"
                            }
                        },
                        {
                            headers: {
                                accept: "application/json",
                                authorization: `Bearer ${leonardoKey}`,
                                "content-type": "application/json",
                            }
                        }
                    );

                    const generationId = leoResponse.data?.sdGenerationJob?.generationId;
                    if (generationId) {
                        const tempUrl = await pollLeonardoJob(generationId, leonardoKey);
                        const uploadResult = await cloudinary.uploader.upload(tempUrl, {
                            folder: "ai-generations",
                        });
                        mediaUrl = uploadResult.secure_url;
                    }
                }
            } catch (err: any) {
                console.error("Image generation failed:", err?.response?.data || err?.message);
            }
        }

        const generation = await Generation.create({
            user: req.user._id,
            prompt,
            content,
            mediaUrl,
            mediaType: mediaUrl ? "image" : undefined,
            tone,
            platformVariants,
        });

        res.json(generation);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get generations
// GET /api/posts/generations
export const getGenerations = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const generations = await Generation.find({ user: req.user._id }).sort({ createdAt: -1 });
        res.json(generations);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get posts
// GET /api/posts
export const getPosts = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const posts = await Post.find({ user: req.user._id }).sort({ scheduledFor: -1, createdAt: -1 });
        res.json(posts);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Helper to parse platforms from string or array
const parsePlatforms = (platforms: any) => {
    if (typeof platforms === "string") {
        try {
            return JSON.parse(platforms);
        } catch (e) {
            return platforms.split(",").map((p: string) => p.trim()).filter(Boolean);
        }
    }
    return platforms;
};

// Schedule or create post (supports draft, scheduled, or publishNow)
// POST /api/posts
export const schedulePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { content, title, platforms, pillar, scheduledFor, status, publishNow } = req.body;
        const parsedPlatforms = parsePlatforms(platforms);

        let mediaUrl: string | undefined = req.body.mediaUrl;
        let mediaType: "image" | "video" | undefined = req.body.mediaType;

        if (req.file) {
            try {
                const result = await new Promise<any>((resolve, reject) => {
                    const stream = cloudinary.uploader.upload_stream({
                        resource_type: "auto",
                        folder: "social-scheduler"
                    }, (error, result) => {
                        if (error) reject(error);
                        else resolve(result);
                    });
                    stream.end(req.file!.buffer);
                });
                mediaUrl = result.secure_url;
                mediaType = result.resource_type === "video" ? "video" : "image";
            } catch (uploadError: any) {
                console.error("Cloudinary upload error:", uploadError);
                res.status(400).json({
                    message: `Cloudinary Upload Failed (403): ${uploadError?.message || "Invalid Cloudinary API credentials in server/.env"}`
                });
                return;
            }
        }

        const isPublishNow = publishNow === true || publishNow === "true";
        const post = await Post.create({
            user: req.user._id,
            content,
            ...(title ? { title } : {}),
            platforms: parsedPlatforms,
            ...(pillar ? { pillar } : {}),
            mediaUrl,
            mediaType,
            scheduledFor: scheduledFor || new Date(),
            status: isPublishNow ? "scheduled" : (status || "scheduled"),
        });

        if (isPublishNow) {
            await publishSinglePost(post);
            const refreshed = await Post.findById(post._id);
            res.status(201).json(refreshed || post);
            return;
        }

        res.status(201).json(post);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Update post (edit content, title, platforms, scheduledFor, status)
// PATCH /api/posts/:id
export const updatePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const post = await Post.findOne({ _id: req.params.id, user: req.user._id });
        if (!post) {
            res.status(404).json({ message: "Post not found" });
            return;
        }

        const { content, title, platforms, pillar, scheduledFor, status, mediaUrl, mediaType } = req.body;
        if (content !== undefined) post.content = content;
        if (title !== undefined) post.title = title;
        if (platforms !== undefined) post.platforms = parsePlatforms(platforms);
        if (pillar !== undefined) post.pillar = pillar;
        if (scheduledFor !== undefined) post.scheduledFor = new Date(scheduledFor);
        if (status !== undefined) post.status = status;
        if (mediaUrl !== undefined) post.mediaUrl = mediaUrl || undefined;
        if (mediaType !== undefined) post.mediaType = mediaType || undefined;

        if (status === "scheduled" || status === "draft") {
            post.errorMessage = undefined;
        }

        await post.save();
        res.json(post);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Delete post
// DELETE /api/posts/:id
export const deletePost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const deleted = await Post.findOneAndDelete({ _id: req.params.id, user: req.user._id });
        if (!deleted) {
            res.status(404).json({ message: "Post not found" });
            return;
        }
        res.json({ message: "Post deleted successfully" });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Retry a failed post or publish any post immediately
// POST /api/posts/:id/retry  &  POST /api/posts/:id/publish
export const publishOrRetryPost = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const post = await Post.findOne({ _id: req.params.id, user: req.user._id });
        if (!post) {
            res.status(404).json({ message: "Post not found" });
            return;
        }

        const result = await publishSinglePost(post);
        const refreshed = await Post.findById(post._id);

        if (result.status === "failed") {
            res.status(400).json({
                message: result.error || "Failed to publish post",
                post: refreshed || post,
            });
            return;
        }

        res.json({ message: "Post published successfully", post: refreshed || post });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get Media Library (aggregated from Posts & AI Generations)
// GET /api/posts/media
export const getMediaLibrary = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [posts, generations] = await Promise.all([
            Post.find({ user: req.user._id, mediaUrl: { $exists: true, $ne: "" } })
                .select("mediaUrl mediaType content createdAt")
                .sort({ createdAt: -1 }),
            Generation.find({ user: req.user._id, mediaUrl: { $exists: true, $ne: "" } })
                .select("mediaUrl mediaType prompt createdAt")
                .sort({ createdAt: -1 }),
        ]);

        const seen = new Set<string>();
        const mediaItems: any[] = [];

        for (const gen of generations) {
            if (gen.mediaUrl && !seen.has(gen.mediaUrl)) {
                seen.add(gen.mediaUrl);
                mediaItems.push({
                    url: gen.mediaUrl,
                    type: gen.mediaType || "image",
                    source: "ai",
                    label: gen.prompt,
                    createdAt: (gen as any).createdAt,
                });
            }
        }

        for (const post of posts) {
            if (post.mediaUrl && !seen.has(post.mediaUrl)) {
                seen.add(post.mediaUrl);
                mediaItems.push({
                    url: post.mediaUrl,
                    type: post.mediaType || "image",
                    source: "upload",
                    label: post.content,
                    createdAt: (post as any).createdAt,
                });
            }
        }

        mediaItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        res.json(mediaItems);
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};

// Get Analytics Summary
// GET /api/posts/analytics
export const getAnalytics = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const [posts, totalGenerations] = await Promise.all([
            Post.find({ user: req.user._id }).sort({ createdAt: -1 }),
            Generation.countDocuments({ user: req.user._id }),
        ]);

        const statusCounts = {
            scheduled: 0,
            published: 0,
            draft: 0,
            failed: 0,
        };

        const platformCounts: Record<string, number> = {
            tiktok: 0,
            youtube: 0,
            instagram: 0,
        };

        for (const post of posts) {
            if (post.status && statusCounts[post.status as keyof typeof statusCounts] !== undefined) {
                statusCounts[post.status as keyof typeof statusCounts]++;
            }
            for (const pl of post.platforms || []) {
                platformCounts[pl] = (platformCounts[pl] || 0) + 1;
            }
        }

        const attempted = statusCounts.published + statusCounts.failed;
        const successRate = attempted > 0 ? Math.round((statusCounts.published / attempted) * 100) : 100;

        // 14-day daily activity series
        const days = 14;
        const dailyMap: Record<string, { date: string; published: number; scheduled: number; failed: number }> = {};
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = d.toISOString().slice(0, 10);
            dailyMap[key] = { date: key, published: 0, scheduled: 0, failed: 0 };
        }

        for (const post of posts) {
            const refDate = new Date(post.scheduledFor || (post as any).createdAt);
            const key = refDate.toISOString().slice(0, 10);
            if (dailyMap[key]) {
                if (post.status === "published") dailyMap[key].published++;
                else if (post.status === "scheduled") dailyMap[key].scheduled++;
                else if (post.status === "failed") dailyMap[key].failed++;
            }
        }

        res.json({
            totalPosts: posts.length,
            totalGenerations,
            statusCounts,
            platformCounts,
            successRate,
            dailySeries: Object.values(dailyMap),
        });
    } catch (error: any) {
        res.status(500).json({ message: error?.message || "Server error" });
    }
};
