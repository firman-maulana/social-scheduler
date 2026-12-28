import mongoose from "mongoose";
const postSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
    title: { type: String },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image", "video"] },
    platforms: [{ type: String, enum: ["tiktok", "youtube", "instagram"] }],
    pillar: { type: String, enum: ["education", "entertainment", "promotion", "storytelling", "behind_the_scenes", "other"], default: "other" },
    scheduledFor: { type: Date, required: true },
    status: { type: String, enum: ["draft", "scheduled", "published",
            "failed"], default: "scheduled" },
    errorMessage: { type: String },
}, { timestamps: true });
export const Post = mongoose.model("Post", postSchema);
