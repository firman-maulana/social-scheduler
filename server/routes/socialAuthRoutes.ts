import express from "express";
import {
    cancelPendingOtp,
    generateAuthUrl,
    getPendingOtps,
    resendPendingOtp,
    syncAccounts,
    verifyAccountTransfer,
} from "../controllers/socialAuthController.js";
import { protect } from "../middlewares/authMiddleware.js";

const socialAuthRouter = express.Router();

socialAuthRouter.get('/sync', protect, syncAccounts);
socialAuthRouter.get('/pending-otps', protect, getPendingOtps);
socialAuthRouter.post('/pending-otps/:id/resend', protect, resendPendingOtp);
socialAuthRouter.post('/verify-transfer', protect, verifyAccountTransfer);
socialAuthRouter.delete('/pending-otps/:id', protect, cancelPendingOtp);
socialAuthRouter.get('/:platform/url', protect, generateAuthUrl);

export default socialAuthRouter;
