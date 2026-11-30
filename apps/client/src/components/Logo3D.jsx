import { useEffect, useRef, useState } from "react";

// The logo traced from /logo-white.png (1000×1000 px, y down): two slanted bars and the emerald between them
const LEFT_BAR = [[200, 234], [375, 355], [375, 662], [200, 761]];
const RIGHT_BAR = LEFT_BAR.map(([x, y]) => [1036 - x, y]); // mirrored around x = 518
const GEM = { x: 517.5, y: 354.5, rx: 140.5, ry: 142.5 };
const MID = { x: 518, y: 486.5 }; // centre of the logo's outline
const UNIT = 100; // image px per world unit
const LOGO_HEIGHT = (761 - 212) / UNIT;
const FOV = 30;

const toWorld = (THREE, [x, y]) => new THREE.Vector2((x - MID.x) / UNIT, -(y - MID.y) / UNIT);

// A cut gem whose outline from the front is the logo's rhombus: a flat table on the front, four crown facets
// sloping to the rim, and a pyramid behind. Non-indexed, so each facet shades flat.
function cutGem(THREE, { rx, ry, front, back, table }) {
  const rim = [[0, ry], [-rx, 0], [0, -ry], [rx, 0]]; // top, left, bottom, right: counterclockwise from the front
  const r = rim.map(([x, y]) => [x, y, 0]);
  const t = rim.map(([x, y]) => [x * table, y * table, front]);
  const tip = [0, 0, -back];
  const points = [];
  const face = (...corners) => corners.forEach((c) => points.push(...c));
  face(t[0], t[1], t[2]);
  face(t[0], t[2], t[3]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(r[i], r[j], t[j]);
    face(r[i], t[j], t[i]);
    face(r[j], r[i], tip);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A soft round glow, or a four-point star, drawn on a canvas for sprites
function spriteTexture(THREE, kind) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (kind === "glow") {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  } else {
    g.translate(64, 64);
    for (const angle of [0, Math.PI / 2]) {
      g.save();
      g.rotate(angle);
      const ray = g.createLinearGradient(-64, 0, 64, 0);
      ray.addColorStop(0, "rgba(255,255,255,0)");
      ray.addColorStop(0.5, "rgba(255,255,255,1)");
      ray.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = ray;
      g.beginPath();
      g.moveTo(-64, 0);
      g.quadraticCurveTo(0, -5, 64, 0);
      g.quadraticCurveTo(0, 5, -64, 0);
      g.fill();
      g.restore();
    }
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 18);
    core.addColorStop(0, "rgba(255,255,255,1)");
    core.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = core;
    g.fillRect(-18, -18, 36, 36);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The Mintora logo in 3D: glossy white bars and a faceted, glowing emerald (the logo's #0ba14b) that sparkles. It tilts toward
// the cursor and a light follows the cursor across it; when the cursor rests it sways gently.
// Three.js loads on demand; until it's ready, or without WebGL, the flat logo shows instead.
// Size it with `className` (keep the logo's ~1.16:1 width:height); the canvas spills past it, unclipped.
export default function Logo3D({ className = "" }) {
  const boxRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};

    (async () => {
      const [THREE, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      const box = boxRef.current;
      if (cancelled || !box) return;

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1;
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.className = "absolute left-1/2 top-1/2 w-[260%] aspect-square -translate-x-1/2 -translate-y-1/2 pointer-events-none";
      box.appendChild(canvas);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = environment;
      const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

      const disposables = [pmrem, environment];
      const keep = (thing) => (disposables.push(thing), thing);
      const logo = new THREE.Group();
      scene.add(logo);

      // The two bars: thick, bevelled, pearly white metal
      const barMaterial = keep(new THREE.MeshPhysicalMaterial({
        color: "#f2f4fa", metalness: 0.4, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.35,
      }));
      const depth = 0.85;
      for (const points of [LEFT_BAR, RIGHT_BAR]) {
        const shape = new THREE.Shape(points.map((p) => toWorld(THREE, p)));
        const geometry = keep(new THREE.ExtrudeGeometry(shape, {
          depth, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.07, bevelSegments: 5, curveSegments: 1,
        }));
        geometry.translate(0, 0, -depth / 2);
        logo.add(new THREE.Mesh(geometry, barMaterial));
      }

      // The emerald: a faceted gem with a glowing core, a halo behind it and sparkles on its facets
      const gem = new THREE.Group();
      gem.position.set((GEM.x - MID.x) / UNIT, -(GEM.y - MID.y) / UNIT, 0.15);
      logo.add(gem);
      const gemGeometry = keep(cutGem(THREE, { rx: GEM.rx / UNIT, ry: GEM.ry / UNIT, front: 0.45, back: 0.8, table: 0.46 }));
      const gemMaterial = keep(new THREE.MeshPhysicalMaterial({
        color: "#0ba14b", emissive: "#06652e", emissiveIntensity: 0.5, metalness: 0.25, roughness: 0.04,
        clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.1, iridescenceIOR: 1.8, envMapIntensity: 1.6,
        flatShading: true,
      }));
      const crystal = new THREE.Mesh(gemGeometry, gemMaterial);
      gem.add(crystal);
      const coreMaterial = keep(new THREE.MeshBasicMaterial({
        color: "#2fd26c", transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const core = new THREE.Mesh(gemGeometry, coreMaterial);
      core.scale.setScalar(1.02);
      gem.add(core);

      const glowTexture = keep(spriteTexture(THREE, "glow"));
      const haloMaterial = keep(new THREE.SpriteMaterial({
        map: glowTexture, color: "#0ba14b", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const halo = new THREE.Sprite(haloMaterial);
      halo.scale.setScalar(5.2);
      halo.position.set(gem.position.x, gem.position.y, -0.6);
      logo.add(halo);

      const starTexture = keep(spriteTexture(THREE, "star"));
      const sparkles = [[-0.35, 0.55, 0.55, 0], [0.55, -0.1, 0.5, 2.1], [0.05, -0.62, 0.45, 4.3]].map(([x, y, z, phase]) => {
        const material = keep(new THREE.SpriteMaterial({
          map: starTexture, color: "#f0fdf4", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        const sprite = new THREE.Sprite(material);
        sprite.position.set(x, y, z);
        gem.add(sprite);
        return { sprite, phase };
      });

      // The emerald's glow spilling onto the bars' inner edges
      const spill = new THREE.PointLight("#1fbf5c", 5, 6, 2);
      spill.position.set(gem.position.x, gem.position.y, 0.9);
      logo.add(spill);

      // A light that follows the cursor, so highlights slide across the logo
      const light = new THREE.PointLight("#ffffff", 60, 0, 2);
      light.position.set(0, 2, 7);
      scene.add(light);

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Fit the camera so the logo fills `box`, with the bigger canvas around it
      const fit = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const pxPerUnit = box.clientHeight / (LOGO_HEIGHT * 1.04);
        camera.position.z = h / pxPerUnit / (2 * Math.tan((FOV * Math.PI) / 360));
        camera.updateProjectionMatrix();
        if (still) renderer.render(scene, camera);
      };
      const observer = new ResizeObserver(fit);
      observer.observe(box);
      fit();

      const aim = { x: 0, y: 0, moved: -1e9 };
      const tilt = { x: 0, y: 0 };
      const onMove = (e) => {
        const r = box.getBoundingClientRect();
        aim.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
        aim.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
        aim.moved = performance.now();
      };

      let raf = 0;
      const draw = (now) => {
        const t = now / 1000;
        const resting = now - aim.moved > 2500;
        const wantY = resting ? Math.sin(t * 0.5) * 0.22 : aim.x * 0.6;
        const wantX = resting ? Math.sin(t * 0.37) * 0.08 : aim.y * 0.4;
        tilt.y += (wantY - tilt.y) * 0.06;
        tilt.x += (wantX - tilt.x) * 0.06;
        logo.rotation.set(tilt.x, tilt.y, 0);

        crystal.rotation.y = Math.sin(t * 0.9) * 0.3 + tilt.y * 0.6;
        core.rotation.y = crystal.rotation.y;
        coreMaterial.opacity = 0.12 + 0.1 * Math.sin(t * 2.2);
        haloMaterial.opacity = 0.38 + 0.14 * Math.sin(t * 1.6);
        gemMaterial.emissiveIntensity = 0.45 + 0.2 * Math.sin(t * 2.2);
        spill.intensity = 4 + 2 * Math.sin(t * 2.2);
        for (const { sprite, phase } of sparkles) {
          const flash = Math.pow(Math.max(0, Math.sin(t * 1.3 + phase)), 24);
          sprite.material.opacity = flash;
          sprite.scale.setScalar(0.2 + flash * 0.9);
          sprite.material.rotation = t * 0.8 + phase;
        }

        const lx = resting ? Math.sin(t * 0.5) * 3 : aim.x * 6;
        const ly = resting ? 2 : -aim.y * 4;
        light.position.x += (lx - light.position.x) * 0.08;
        light.position.y += (ly - light.position.y) * 0.08;

        renderer.render(scene, camera);
        if (!still) raf = requestAnimationFrame(draw);
      };

      if (still) {
        logo.rotation.set(0.06, -0.2, 0);
        renderer.render(scene, camera);
      } else {
        window.addEventListener("pointermove", onMove, { passive: true });
        raf = requestAnimationFrame(draw);
      }
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", onMove);
        observer.disconnect();
        for (const thing of disposables) thing.dispose();
        renderer.dispose();
        canvas.remove();
      };
    })().catch((err) => console.warn("3D logo unavailable:", err));

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <img
        src="/logo-white.png"
        alt="Mintora"
        className={`absolute left-1/2 top-1/2 w-[157%] max-w-none -translate-x-1/2 -translate-y-1/2 transition-opacity duration-500 ${ready ? "opacity-0" : "opacity-100"}`}
      />
    </div>
  );
}
