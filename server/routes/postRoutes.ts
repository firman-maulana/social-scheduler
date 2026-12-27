import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import {
    deletePost,
    generatePost,
    getAnalytics,
    getGenerations,
    getMediaLibrary,
    getPosts,
    publishOrRetryPost,
    schedulePost,
    updatePost,
} from "../controllers/postController.js";
import { upload } from "../config/multer.js";

const postRouter = express.Router();

postRouter.get('/', protect, getPosts);
postRouter.get('/generations', protect, getGenerations);
postRouter.get('/media', protect, getMediaLibrary);
postRouter.get('/analytics', protect, getAnalytics);
postRouter.post('/', protect, upload.single("media"), schedulePost);
postRouter.post('/generate', protect, generatePost);
postRouter.patch('/:id', protect, updatePost);
postRouter.delete('/:id', protect, deletePost);
postRouter.post('/:id/retry', protect, publishOrRetryPost);
postRouter.post('/:id/publish', protect, publishOrRetryPost);

export default postRouter;
