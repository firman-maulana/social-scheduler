import mongoose from "mongoose";
const accountTransferOtpSchema = new mongoose.Schema({
    ownerUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    requestingUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    account: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true },
    platform: { type: String, required: true },
    handle: { type: String, required: true },
    zernioAccountId: { type: String, required: true },
    avatarUrl: { type: String },
    otpCode: { type: String, required: true },
    expiresAt: { type: Date, required: true },
}, { timestamps: true });
// Keep document for 5 minutes after expiry so users can still click "Resend OTP"
accountTransferOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 300 });
export const AccountTransferOtp = mongoose.model("AccountTransferOtp", accountTransferOtpSchema);
// Ensure existing MongoDB index updates from expireAfterSeconds: 0 to 300
AccountTransferOtp.syncIndexes().catch(() => { });
