import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { isAddress } from "viem";
import { AlertCircle, ArrowRight, Loader2, ShieldCheck, Wallet } from "lucide-react";
import AmbientBackground from "@/components/AmbientBackground";
import Logo3D from "@/components/Logo3D";
import { useSeo } from "@/hooks/use-seo";
import { pageSeo } from "@/lib/seo";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const sameWallet = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const formatDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
// The input pill reshaping into the result card
const MORPH = { type: "spring", stiffness: 210, damping: 28, mass: 0.9 };
// What's inside the pill or card fades out fast, and in once the shape has mostly settled
const contentFade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.3, delay: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

// Whether a wallet is already registered
function useAirdropStatus(address) {
  return useQuery({
    queryKey: ["airdrop", "status", address?.toLowerCase()],
    queryFn: async () => {
      const res = await fetch(`${BASE_URL}/api/airdrop/${address}`);
      if (!res.ok) throw new Error("Could not check this wallet");
      return res.json();
    },
    enabled: !!address,
    staleTime: 60_000,
  });
}

// A check mark that pops in and draws itself: chrome for DONE, outlined glass for "already registered"
function CheckBadge({ soft = false }) {
  return (
    <div className="relative mx-auto w-28 h-28">
      <motion.span
        aria-hidden
        className="absolute inset-0 rounded-full bg-sky-200/40"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: [0.6, 1.5], opacity: [0.7, 0] }}
        transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }}
      />
      <motion.div
        className={`absolute inset-0 rounded-full flex items-center justify-center ${
          soft
            ? "border-2 border-white/60 bg-white/10 text-white backdrop-blur-md"
            : "bg-gradient-to-b from-white to-slate-300 text-slate-900 shadow-[0_0_60px_-6px_rgba(147,197,253,0.85),inset_0_1px_0_#fff]"
        }`}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 17 }}
      >
        <svg viewBox="0 0 24 24" className="w-14 h-14" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.25, duration: 0.45, ease: "easeOut" }}
          />
        </svg>
      </motion.div>
    </div>
  );
}

// A hairline across the page joined to the logo by a short stem (1.5px: under the site's 85% zoom a 1px
// line can round down to nothing). Both draw in on load; then every few
// seconds a green light rises up the stem, flashes where they meet and runs out to both edges.
function LogoBeam() {
  const pulse =
    "bg-[linear-gradient(90deg,transparent_0%,rgba(11,161,75,0.4)_9%,rgba(220,252,231,0.95)_15%,transparent_16%)]";
  return (
    <>
      <div aria-hidden className="absolute left-1/2 top-0 h-[1.5px] w-[calc(100vw/var(--site-zoom,1))] -translate-x-1/2">
        <div className="beam-draw-x absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.13] to-transparent" />
        <div className="absolute inset-y-0 left-1/2 w-1/2 overflow-hidden">
          <span className={`beam-out absolute inset-0 ${pulse}`} />
        </div>
        <div className="absolute inset-y-0 right-1/2 w-1/2 overflow-hidden -scale-x-100">
          <span className={`beam-out absolute inset-0 ${pulse}`} />
        </div>
        <span className="beam-dot absolute left-1/2 top-1/2 -ml-1 -mt-1 w-2 h-2 rounded-full bg-green-200 shadow-[0_0_12px_3px_rgba(11,161,75,0.85)]" />
      </div>
      <div aria-hidden className="beam-draw-y relative w-[1.5px] h-10 md:h-14 overflow-hidden bg-gradient-to-b from-white/[0.16] to-white/[0.05]">
        <span className="beam-up absolute inset-0 bg-[linear-gradient(to_bottom,transparent_0%,rgba(220,252,231,0.95)_35%,rgba(11,161,75,0.55)_60%,transparent_100%)]" />
      </div>
    </>
  );
}

// What the result card shows: the check, DONE (or "Already registered"), the wallet and when it signed up
function ResultContent({ result }) {
  const done = result.kind === "done";
  return (
    <>
      <CheckBadge soft={!done} />
      <h2 className={`mt-6 font-display ${done ? "text-liquid text-6xl md:text-7xl font-extrabold tracking-[0.25em] pl-[0.25em]" : "text-3xl font-bold text-white"}`}>
        {done ? "DONE" : "Already registered"}
      </h2>
      <div className="mt-6 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-5 py-2.5">
        <Wallet className="w-5 h-5 text-white/70" />
        <span className="font-mono text-base text-white" title={result.address}>{short(result.address)}</span>
      </div>
      {result.registeredAt && <p className="mt-2.5 text-sm text-white/50">Registered {formatDate(result.registeredAt)}</p>}
    </>
  );
}

// The wallet field and arrow button; once registered, the field's glass pill reshapes into the result card
// (the arrow shrinks away, the field fades out and the card's content fades in)
function AirdropBox({ connected, result, onResult }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const value = draft ?? connected ?? "";
  const card = !!result;

  const register = async (e) => {
    e.preventDefault();
    const address = value.trim();
    setErr("");
    if (!address) return setErr("Enter your EVM wallet address.");
    if (!isAddress(address)) return setErr("That isn't a valid EVM wallet address. It starts with 0x and has 40 more characters.");
    setBusy(true);
    try {
      const res = await fetch(`${BASE_URL}/api/airdrop/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status !== 201 && res.status !== 409) throw new Error(body.message || "Could not register right now. Try again in a moment.");
      queryClient.setQueryData(["airdrop", "status", body.address], { address: body.address, registered: true, registeredAt: body.registeredAt });
      onResult({ kind: res.status === 201 ? "done" : "already", address: body.address, registeredAt: body.registeredAt });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <LayoutGroup>
      <form
        onSubmit={register}
        noValidate
        className={`relative mx-auto flex items-start justify-center gap-3 md:gap-4 w-full ${card ? "max-w-xl" : "max-w-3xl"}`}
      >
        <label htmlFor="airdrop-wallet" className="sr-only">EVM wallet address</label>
        <motion.div
          layout
          transition={MORPH}
          style={{ borderRadius: 38 }}
          role={card ? "status" : undefined}
          className={`relative min-w-0 overflow-hidden border backdrop-blur-xl transition-colors ${
            card
              ? "w-full bg-white/[0.06] border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_30px_80px_-30px_rgba(0,0,0,0.8)]"
              : `flex-1 bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_40px_-12px_rgba(0,0,0,0.6)] focus-within:bg-white/[0.1] ${
                  err ? "border-rose-400/70" : "border-white/20 focus-within:border-white/45"
                }`
          }`}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {card ? (
              <motion.div key="card" layout {...contentFade} className="px-8 py-11 md:px-12 text-center">
                <ResultContent result={result} />
              </motion.div>
            ) : (
              <motion.div key="field" layout {...contentFade} className="relative">
                <Wallet className="absolute left-5 md:left-7 top-1/2 -translate-y-1/2 w-5 h-5 md:w-6 md:h-6 text-white/55 pointer-events-none" />
                <input
                  id="airdrop-wallet"
                  value={value}
                  onChange={(e) => { setDraft(e.target.value); setErr(""); }}
                  placeholder="Enter your EVM wallet address"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                  aria-invalid={!!err}
                  aria-describedby="airdrop-wallet-help"
                  className="w-full h-14 sm:h-16 md:h-[76px] bg-transparent pl-12 md:pl-16 pr-5 md:pr-8 text-white font-mono text-sm sm:text-base md:text-lg placeholder:font-sans placeholder:text-white/45 outline-none disabled:opacity-60"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <AnimatePresence mode="popLayout" initial={false}>
          {!card && (
            <motion.button
              key="go"
              layout
              type="submit"
              disabled={busy}
              aria-label="Register this wallet for the airdrop"
              title="Register"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              whileHover={busy ? undefined : { scale: 1.05 }}
              whileTap={busy ? undefined : { scale: 0.95 }}
              transition={MORPH}
              className="group w-14 h-14 sm:w-16 sm:h-16 md:w-[76px] md:h-[76px] shrink-0 rounded-full grid place-items-center bg-gradient-to-b from-white to-slate-200 text-slate-900 shadow-[0_10px_30px_-8px_rgba(147,197,253,0.75),inset_0_1px_0_#fff] disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-6 h-6 md:w-7 md:h-7 animate-spin" /> : <ArrowRight className="w-6 h-6 md:w-7 md:h-7 transition-transform group-hover:translate-x-1" />}
            </motion.button>
          )}
        </AnimatePresence>

        {!card && (
          <div id="airdrop-wallet-help" className="absolute inset-x-0 top-full mt-4 px-6 text-center text-sm md:text-[15px] [text-shadow:0_1px_8px_rgba(0,0,0,0.7)]">
            {err ? (
              <p className="flex items-start justify-center gap-1.5 text-rose-300">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {err}
              </p>
            ) : connected && !sameWallet(value.trim(), connected) ? (
              <button type="button" onClick={() => setDraft(null)} className="text-white/70 hover:text-white underline-offset-4 hover:underline">
                Use my connected wallet ({short(connected)})
              </button>
            ) : (
              <p className="text-white/70">
                {connected ? "Filled in from your connected wallet. " : ""}Free: no transaction, no gas. One sign-up per wallet.
              </p>
            )}
          </div>
        )}
      </form>
    </LayoutGroup>
  );
}

// The airdrop sign-up: enter an EVM wallet, register once, see DONE (or "Already registered")
export default function PointProgram() {
  useSeo(pageSeo("/rewards"));
  const { address: connected } = useAccount();
  const { data: status } = useAirdropStatus(connected);
  const [result, setResult] = useState(null);

  // A connected wallet that's already on the list goes straight to "Already registered"
  const shown = result ?? (status?.registered ? { kind: "already", address: status.address, registeredAt: status.registeredAt } : null);

  // How far the result card reaches below the input's row, so the space under it can make room
  const rowRef = useRef(null);
  const boxRef = useRef(null);
  const [overhang, setOverhang] = useState(0);
  useEffect(() => {
    const measure = () => setOverhang(Math.max(0, (boxRef.current?.offsetHeight ?? 0) - (rowRef.current?.offsetHeight ?? 0)));
    const observer = new ResizeObserver(measure);
    observer.observe(boxRef.current);
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative -mt-16 min-h-[calc(100vh/var(--site-zoom,1))] overflow-x-clip text-white">
      <AmbientBackground />

      {/* The logo and headline take a fixed half of the screen (less half the input), so the input sits at
          the centre and nothing below can move the headline. The input's row keeps the input's height;
          the result card grows down from it, and the space below makes room (the page scrolls if it must).
          The page starts under the navbar. */}
      <div className="enter-each enter-rise [--enter-step:110ms] relative z-10 sm:pr-12 min-h-[calc(100vh/var(--site-zoom,1))] flex flex-col px-4">
        <div className="shrink-0 flex flex-col justify-end min-h-[calc((100vh/var(--site-zoom,1)-56px)/2)] sm:min-h-[calc((100vh/var(--site-zoom,1)-64px)/2)] md:min-h-[calc((100vh/var(--site-zoom,1)-76px)/2)]">
          <div className="flex flex-col items-center text-center pt-24 pb-10 md:pb-12">
            <div className="relative flex flex-col items-center">
              <LogoBeam />
              <Logo3D className="mt-1 w-[111px] h-[96px] md:w-[148px] md:h-[128px]" />
            </div>
            <h1 className="mt-6 pb-1 text-liquid font-display font-bold whitespace-nowrap leading-[1.15] tracking-tight text-[clamp(1.6rem,6.6vw,5.75rem)]">
              Register for the Mintora Airdrop
            </h1>
          </div>
        </div>

        <div ref={rowRef} className="relative w-full h-14 sm:h-16 md:h-[76px]">
          <div ref={boxRef} className="absolute inset-x-0 top-0">
            <AirdropBox connected={connected} result={shown} onResult={setResult} />
          </div>
        </div>

        <div aria-hidden className="grow" style={{ minHeight: overhang ? overhang + 80 : undefined }} />

        <p className="absolute inset-x-0 bottom-6 px-4 sm:pr-12 flex items-start justify-center gap-2 text-center text-xs text-white/35">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
          Mintora will never ask for your seed phrase or private key, or ask you to send funds to register.
        </p>
      </div>
    </div>
  );
}
