import { ethers } from "ethers";
import { AirdropRegistration } from "../models/AirdropRegistration.js";

// The lowercase wallet address in `value`, or null if it isn't a usable EVM address
function walletOf(value) {
    const text = String(value ?? "").trim();
    if (!ethers.isAddress(text)) return null;
    const address = text.toLowerCase();
    return address === ethers.ZeroAddress ? null : address;
}

const ALREADY = "This wallet is already registered for the airdrop.";

// Airdrop sign-up: one registration per EVM wallet
export function registerAirdropRoutes(app) {
    // How many wallets have signed up
    app.get("/api/airdrop/stats", async (req, res) => {
        try {
            res.json({ total: await AirdropRegistration.estimatedDocumentCount() });
        } catch (err) {
            res.status(500).json({ message: "Could not load airdrop stats." });
        }
    });

    // Whether a wallet is registered, and since when
    app.get("/api/airdrop/:address", async (req, res) => {
        const address = walletOf(req.params.address);
        if (!address) return res.status(400).json({ message: "Enter a valid EVM wallet address." });
        try {
            const row = await AirdropRegistration.findOne({ walletAddress: address }).lean();
            res.json({ address, registered: !!row, registeredAt: row?.createdAt ?? null });
        } catch (err) {
            res.status(500).json({ message: "Could not check this wallet." });
        }
    });

    // Registers a wallet; a wallet that's already on the list gets 409 with its original date
    app.post("/api/airdrop/register", async (req, res) => {
        const address = walletOf(req.body?.address);
        if (!address) return res.status(400).json({ message: "Enter a valid EVM wallet address (0x followed by 40 characters)." });
        try {
            const row = await AirdropRegistration.create({ walletAddress: address });
            res.status(201).json({ address, registered: true, alreadyRegistered: false, registeredAt: row.createdAt });
        } catch (err) {
            if (err.code !== 11000) {
                console.error("Airdrop registration error:", err);
                return res.status(500).json({ message: "Could not register right now. Try again in a moment." });
            }
            const row = await AirdropRegistration.findOne({ walletAddress: address }).lean().catch(() => null);
            res.status(409).json({ address, registered: true, alreadyRegistered: true, registeredAt: row?.createdAt ?? null, message: ALREADY });
        }
    });
}
