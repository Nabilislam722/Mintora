import mongoose from "mongoose";

// One wallet signed up for the Mintora airdrop (one row per wallet)
const airdropRegistrationSchema = new mongoose.Schema({
    walletAddress: { type: String, required: true, unique: true, lowercase: true },
    createdAt: { type: Date, default: Date.now },
});

export const AirdropRegistration = mongoose.model("AirdropRegistration", airdropRegistrationSchema);
