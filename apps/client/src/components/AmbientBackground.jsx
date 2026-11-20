import { useEffect, useRef } from "react";

// Site green, teal and violet, as the orbiting lights' colours
const GREEN = "rgba(16, 185, 129, 0.75)";
const TEAL = "rgba(45, 212, 191, 0.65)";
const VIOLET = "rgba(167, 139, 250, 0.7)";

// A hairline circle that drifts slowly while a soft arc and a glowing dot orbit it
function Ring({ className, color, spin, reverse = false, float, floatX, floatY }) {
  return (
    <div
      className={`ambient-float absolute ${className}`}
      style={{ "--float-time": float, "--float-x": floatX, "--float-y": floatY }}
    >
      <div className="relative w-full h-full rounded-full border border-white/[0.06]">
        <div
          className="ambient-spin absolute -inset-px rounded-full"
          style={{ "--spin-time": spin, animationDirection: reverse ? "reverse" : "normal" }}
        >
          <div className={`ambient-arc absolute inset-0 rounded-full ${reverse ? "-scale-x-100" : ""}`} style={{ "--ring": color }} />
          <span
            className="absolute left-1/2 top-0 w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: color, boxShadow: `0 0 14px 3px ${color}` }}
          />
        </div>
      </div>
    </div>
  );
}

// A calm, dark backdrop fixed behind the page, in the site's own near-black with a touch of navy:
// a breathing spotlight, drifting hairline rings with lights orbiting them, a breathing iridescent glow
// along the bottom, and a faint light that follows the cursor. Nothing distorts; for reduced motion it all holds still and the cursor light stays off.
export default function AmbientBackground() {
  const lightRef = useRef(null);

  useEffect(() => {
    const light = lightRef.current;
    if (!light || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const pos = { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
    const target = { ...pos };
    let raf = 0;
    const place = () => {
      light.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%)`;
    };
    // Eases toward the cursor and stops once it has caught up
    const step = () => {
      pos.x += (target.x - pos.x) * 0.05;
      pos.y += (target.y - pos.y) * 0.05;
      place();
      raf = Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      light.style.opacity = "1";
      if (!raf) raf = requestAnimationFrame(step);
    };

    place();
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden bg-[#0b0d14]">
      <div className="ambient-spotlight absolute left-1/2 top-[37%] w-[75vw] max-w-[1150px] aspect-[1.7] rounded-full bg-[radial-gradient(closest-side,rgba(128,134,170,0.38),rgba(36,42,70,0.28)_50%,transparent)]" />

      <Ring className="-left-[200px] -top-[320px] w-[660px] h-[660px]" color={GREEN} spin="44s" float="26s" floatX="18px" floatY="14px" />
      <Ring className="-right-[170px] top-[16%] w-[400px] h-[400px]" color={VIOLET} spin="56s" reverse float="30s" floatX="-16px" floatY="20px" />
      <Ring className="left-1/2 -bottom-[230px] -ml-[220px] w-[440px] h-[440px]" color={TEAL} spin="34s" float="22s" floatX="0px" floatY="-14px" />

      <div className="ambient-glow absolute left-1/2 -bottom-20 w-[85vw] max-w-[1250px] h-44 rounded-[100%] bg-[linear-gradient(90deg,transparent,#10b981_15%,#2dd4bf_32%,#60a5fa_55%,#a78bfa_78%,transparent)] blur-3xl" />

      <div
        ref={lightRef}
        className="absolute left-0 top-0 w-[600px] h-[600px] rounded-full bg-[radial-gradient(closest-side,rgba(180,186,255,0.08),transparent)] opacity-0 transition-opacity duration-1000"
      />
    </div>
  );
}
