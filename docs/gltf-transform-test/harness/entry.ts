import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
declare const THREE: any;
const q = new URLSearchParams(location.search);
const file = q.get("f")!, n = Number(q.get("n") ?? 1), view = q.get("v") ?? "front";
const W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ antialias: true }); r.setPixelRatio(Number(q.get("dpr") ?? 1)); r.setSize(W, H);
r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xbcd4e6);
const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 5, 4); scene.add(sun);
const cam = new THREE.PerspectiveCamera(35, W / H, 0.01, 100);
const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
const d = new DRACOLoader(); d.setDecoderPath("/draco/"); L.setDRACOLoader(d);
(async () => {
  const t0 = performance.now();
  const buf = await (await fetch(file, { cache: "no-store" })).arrayBuffer();
  const t1 = performance.now();
  L.parse(buf, "", (g: any) => {
    const t2 = performance.now();
    const tmpl = g.scene; const s = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) { const o = i ? tmpl.clone() : tmpl; o.position.set((i % s) * 1.1 - (s - 1) * 0.55, 0, Math.floor(i / s) * 1.1 - (s - 1) * 0.55); scene.add(o); }
    if (view === "front") { cam.position.set(0.25, 0.15, 1.45); cam.lookAt(0, 0, 0); }
    else if (view === "close") { cam.position.set(0.18, 0.05, 0.55); cam.lookAt(0.05, 0, 0); }
    else { cam.position.set(0, s * 1.1, s * 1.5); cam.lookAt(0, 0, 0); }
    r.render(scene, cam);
    const tri = r.info.render.triangles, gpuMem = r.info.memory;
    (window as any).__res = { fetchMs: t1 - t0, parseMs: t2 - t1, firstFrameMs: performance.now() - t0, bytes: buf.byteLength, tri, gpuMem };
    if (q.get("fps")) {
      let frames = 0; const start = performance.now();
      const loop = () => { for (const c of scene.children) c.rotation && (c.rotation.y += 0.002); r.render(scene, cam); frames++;
        if (performance.now() - start < 6000) requestAnimationFrame(loop); else (window as any).__res.fps = frames / ((performance.now() - start) / 1000); };
      requestAnimationFrame(loop);
    } else (window as any).__res.fps = -1;
  }, (e: any) => { (window as any).__res = { error: String(e?.message ?? e) }; });
})();
