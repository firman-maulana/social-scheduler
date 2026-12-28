import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import {
    getInboxPosts,
    getPostComments,
    replyToComment,
} from "../controllers/commentController.js";

const commentRouter = express.Router();

commentRouter.get('/posts', protect, getInboxPosts);
commentRouter.get('/posts/:postId', protect, getPostComments);
commentRouter.post('/posts/:postId/reply', protect, replyToComment);

export default commentRouter;
