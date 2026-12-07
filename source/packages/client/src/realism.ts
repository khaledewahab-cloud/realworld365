// Visual realism helpers (rendering only: never touches the simulation, so the
// determinism hash is unchanged).
//  - Image-based lighting: the current sky is rendered into a PMREM environment map,
//    so every PBR material gets realistic ambient light and reflections.
//  - Ground macro variation: breaks the flat, saturated "cartoon" lawn with large-scale
//    patches of drier / darker grass (world-space noise in the shader).
declare const THREE: any;

export const isLowEnd = (() => {
  try {
    const forced = localStorage.getItem("rw.lite"); if (forced === "1") return true; if (forced === "0") return false;   // user's choice on the quality button wins
    const ua = navigator.userAgent || "", mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900);
    return mobile || (navigator.hardwareConcurrency || 8) <= 2;
  } catch { return false; }
})();

export function initRealism(o: { renderer: any; scene: any; skyMat: any; hemi: any }) {
  const { renderer, scene, skyMat } = o;
  // --- IBL from the procedural sky
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  // Lighting sky: a vertex-coloured sphere (standard MeshBasicMaterial, works on every GPU),
  // re-coloured from the live sky colours and sun direction before each capture.
  const u = skyMat.uniforms;
  const skyGeo = new THREE.SphereGeometry(50, 32, 16), pos = skyGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3); skyGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  envScene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const d = new THREE.Vector3(), sd = new THREE.Vector3(), c = new THREE.Color();
  function paintSky() {
    sd.copy(u.sunDir.value).normalize();
    for (let i = 0; i < pos.count; i++) {
      d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const y = Math.max(0, d.y), sdot = Math.max(0, d.dot(sd));
      c.copy(u.hor.value).lerp(u.top.value, Math.sqrt(y));
      const glow = Math.pow(sdot, 48) * 4 + Math.pow(sdot, 4) * 0.35;
      c.r += u.sunCol.value.r * glow; c.g += u.sunCol.value.g * glow; c.b += u.sunCol.value.b * glow;
      c.convertSRGBToLinear(); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    skyGeo.attributes.color.needsUpdate = true;
  }
  const groundMat = new THREE.MeshBasicMaterial({ color: 0x3b4630 });
  const g = new THREE.Mesh(new THREE.CircleGeometry(45, 32), groundMat); g.rotation.x = -Math.PI / 2; g.position.y = -2; envScene.add(g);
  let rt: any = null, lastKey = "", lastAt = -1e9;
  const off = (() => { try { return localStorage.getItem("rw.noibl") === "1"; } catch { return false; } })();
  function update(day: number, over: number) {
    if (off) return;
    const now = performance.now(), key = Math.round(day * 20) + ":" + Math.round(over * 10);
    if (key === lastKey && now - lastAt < 20000) return;
    if (now - lastAt < (isLowEnd ? 8000 : 2500) && rt) return;
    lastKey = key; lastAt = now;
    try {
      paintSky();
      groundMat.color.setRGB(0.05 + 0.18 * day, 0.06 + 0.22 * day, 0.04 + 0.14 * day);
      const next = pmrem.fromScene(envScene, 0.02, 0.1, 200);
      scene.environment = next.texture; if (rt) rt.dispose(); rt = next;
    } catch { /* WebGL without float/half-float support: keep hemisphere light only */ }
  }
  return { update, get hasEnv() { return !!rt; } };
}

/** Add large-scale world-space colour variation to a grass/ground material. */
export function grassMacro(m: any) {
  m.onBeforeCompile = (sh: any) => {
    sh.vertexShader = "varying vec3 vRwWP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRwWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "varying vec3 vRwWP;\nfloat rwH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat rwN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rwH(i),rwH(i+vec2(1,0)),f.x),mix(rwH(i+vec2(0,1)),rwH(i+vec2(1,1)),f.x),f.y);}\n" +
      sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 q = vRwWP.xz;
        float n = rwN(q*0.012)*0.55 + rwN(q*0.045)*0.3 + rwN(q*0.19)*0.15;
        vec3 dry = vec3(0.80, 0.70, 0.44), lush = vec3(0.52, 0.64, 0.40);
        diffuseColor.rgb *= mix(lush, dry, smoothstep(0.35, 0.75, n)) * (0.72 + 0.36 * rwN(q*0.11)); }`);
  };
  m.customProgramCacheKey = () => "rwGrassMacro";
  m.needsUpdate = true;
}

/** Irregular tree-canopy blob for the distant forest (instead of a perfect ball). */
export function lumpyCanopy(detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    const k = v.x.toFixed(3) + "," + v.y.toFixed(3) + "," + v.z.toFixed(3);   // same vertex on shared faces -> same push (no cracks)
    let f = seen.get(k);
    if (f === undefined) { f = 0.78 + 0.44 * (Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 0.5 + 0.5); seen.set(k, f); }
    v.multiplyScalar(f); if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3;    // flatter underside
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

/** Organic tree canopy: 5 overlapping leaf "lobes" with smooth normals and a light-top/dark-underside vertex shade.
 *  Replaces the faceted icosahedron blobs that read as polygon rocks from above. Unit size (~2 m across), base near y=-0.3. */
export function organicCanopy(detail: number) {
  const lobes = [[0, 0.12, 0, 1], [0.55, -0.05, 0.12, 0.7], [-0.52, 0, 0.18, 0.72], [0.08, 0, -0.56, 0.68], [-0.08, 0.48, -0.06, 0.62], [0.3, 0.3, 0.35, 0.55]];
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = []; let off = 0; const d = new THREE.Vector3();
  lobes.forEach(([cx, cy, cz, r], li) => {
    const g = new THREE.SphereGeometry(1, 9 + detail * 4, 6 + detail * 3), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const f = 1 + 0.16 * Math.sin(d.x * 5.3 + li * 1.7) * Math.sin(d.y * 4.1 + li) * Math.sin(d.z * 5.7 + li * 2.3) + 0.07 * Math.sin(d.x * 13 + d.z * 11 + li);
      let x = cx + d.x * r * f, y = cy + d.y * r * f * 0.82, z = cz + d.z * r * f; if (y < -0.3) y = -0.3 + (y + 0.3) * 0.25;
      pos.push(x, y, z); nor.push(d.x, d.y, d.z);
      const t = Math.min(1, Math.max(0, (y + 0.35) / 1.3)), s = 0.62 + 0.5 * t; col.push(s, s, s * 0.9);
      uv.push(u.getX(i) * 3, u.getY(i) * 2);
    }
    const ix = g.index!; for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off); off += p.count;
  });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** Tropical greens (rain-forest mix: dark rubber/durian, mid kampung trees, a few yellow-green and bronze crowns). */
export const CANOPY_GREENS = [0x2a4a1e, 0x34582a, 0x3f6a2c, 0x4d7432, 0x2f5530, 0x5f7a34, 0x6e7f3a, 0x46603a, 0x3a5e3a, 0x7a7a3e];
