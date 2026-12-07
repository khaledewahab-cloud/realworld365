/* eslint-disable @typescript-eslint/no-explicit-any */
// Landmarks for the organic landscape (display only, nothing here touches the simulation):
//  - a domed mosque (masjid) with a minaret, placed on the first free spot near town
//  - a fishing jetty with bobbing boats (perahu) on the east beach, coconut palms and beach huts along the sand
// The mosque sits on the logical map like a house (it is bent rigidly every frame by main.ts).
// The jetty, boats and palms are built straight in drawn (bent) coordinates and flagged noWarp.
import { W, shoreX, SEA_Y } from "./terrain";
import { bakeInto } from "./bake";
declare const THREE: any;

export interface Landmarks { mosque: [number, number]; jetty: [number, number]; update(t: number, night: number): void; }

export function initLandmarks(o: { scene: any; G: any; M: any; mat: any; BASE: number; free: (x: number, z: number, m: number) => boolean; rnd: (s: number) => () => number; lowEnd: boolean }): Landmarks {
  const { scene, G, M, mat, BASE } = o;
  const add = (geo: any, m: any, x: number, y: number, z: number, p: any, shadow = true) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.castShadow = shadow; k.receiveShadow = true; p.add(k); return k; };

  // ------------------------------------------------------------------ masjid
  let mx = 0, mz = 0; found: for (let r = 70; r < 420; r += 12) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2 + 0.4, x = Math.cos(a) * r, z = Math.sin(a) * r; if (o.free(x, z, 24)) { mx = x; mz = z; break found; } }
  const glow = new THREE.MeshStandardMaterial({ color: 0x3a3020, emissive: 0xffc46b, emissiveIntensity: 0, roughness: 0.4 });
  const wall = mat(0xf2eee4, { roughness: 0.85 }), trim = mat(0x2f7a5a, { roughness: 0.5 }), gold = mat(0xd8b04a, { roughness: 0.3, metalness: 0.7 }), domeM = mat(0x2f8a6a, { roughness: 0.35, metalness: 0.2 }), floorM = mat(0xd6d0c4, { roughness: 0.9 }), dark = mat(0x3b3a36);
  const mg = new THREE.Group(); mg.position.set(mx, BASE, mz);
  add(G.boxGeo(40, 3.4, 40, 0), floorM, 0, -2.2, 0, mg);                         // plinth (sinks into slopes)
  add(G.boxGeo(24, 7, 22, 0), wall, 0, 1.2, 0, mg);                                 // prayer hall
  add(G.boxGeo(25, 0.6, 23, 0), trim, 0, 8.2, 0, mg);                               // cornice
  add(G.boxGeo(24, 0.3, 8, 0), floorM, 0, 1.2, 15, mg);                             // front verandah floor
  add(G.boxGeo(25, 0.5, 9, 0), trim, 0, 6.2, 15.2, mg);                             // verandah roof slab
  for (let i = -5; i <= 5; i += 2) add(G.cyl(0.35, 5, 10), wall, i * 2.2, 1.5, 19, mg);   // verandah columns
  // arched windows (dark recess + lit pane at night) on three sides
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { add(G.boxGeo(0.2, 3.2, 1.6, 0, false), glow, s * 12.05, 4.4, i * 4, mg, false); add(new THREE.CylinderGeometry(0.8, 0.8, 0.22, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), glow, s * 12.05, 6, i * 4, mg, false); }
  for (let i = -2; i <= 2; i++) add(G.boxGeo(1.6, 3.2, 0.2, 0, false), glow, i * 4.4, 4.4, -11.05, mg, false);
  add(G.boxGeo(3.2, 4.6, 0.25, 0, false), dark, 0, 3.6, 11.05, mg, false);          // main door
  // drum + main dome + finial
  add(G.cyl(6.4, 2.2, 32), wall, 0, 8.5, 0, mg); add(G.cyl(6.6, 0.4, 32), trim, 0, 10.5, 0, mg);
  const dome = add(new THREE.SphereGeometry(6.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, 10.7, 0, mg); dome.scale.y = 1.25;
  add(G.cyl(0.18, 2.2, 8), gold, 0, 18.6, 0, mg); add(new THREE.SphereGeometry(0.45, 12, 8), gold, 0, 19.4, 0, mg);
  add(new THREE.TorusGeometry(0.7, 0.12, 6, 16, Math.PI * 1.3), gold, 0, 20.6, 0, mg, false).rotation.z = Math.PI * 0.85;   // crescent
  for (const [x, z] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) { add(G.cyl(1.6, 1.4, 16), wall, x, 8.5, z, mg); const d = add(new THREE.SphereGeometry(1.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeM, x, 9.9, z, mg); d.scale.y = 1.3; }
  // minaret
  const mn = [15.5, 13]; add(G.cyl(1.5, 2, 8), wall, mn[0], -1, mn[1], mg); add(G.cyl(1.25, 22, 8), wall, mn[0], 1, mn[1], mg);
  for (const y of [8, 15]) add(G.cyl(1.4, 0.4, 8), trim, mn[0], y, mn[1], mg);
  add(G.cyl(2.1, 0.5, 12), trim, mn[0], 21, mn[1], mg); add(G.cyl(1.0, 2.6, 8), wall, mn[0], 21.5, mn[1], mg);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(G.boxGeo(0.5, 1.4, 0.15, 0, false), glow, mn[0] + Math.cos(a) * 1.02, 22.6, mn[1] + Math.sin(a) * 1.02, mg, false).rotation.y = -a + Math.PI / 2; }
  const md = add(new THREE.SphereGeometry(1.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeM, mn[0], 24.1, mn[1], mg); md.scale.y = 1.6;
  add(G.cyl(0.1, 1.4, 6), gold, mn[0], 26.1, mn[1], mg);
  // low compound wall + gate gap, courtyard paving
  add(G.boxGeo(36, 0.15, 12, 0), floorM, 0, 1.2, 15, mg, false);
  for (const [x, z, w, d] of [[0, -19.5, 39, 0.4], [-19.5, 0, 0.4, 39], [19.5, 0, 0.4, 39], [-12, 19.5, 15, 0.4], [12, 19.5, 15, 0.4]]) add(G.boxGeo(w, 1.4, d, 0), wall, x, 1.2, z, mg);
  scene.add(mg); bakeInto(mg, 0, 1e9);

  // ------------------------------------------------------------------ beach: jetty, boats, palms, huts (built in drawn space)
  const jz = 40, jx = shoreX(jz) - 46;                         // logical root of the jetty on the sand
  const [rx, , rz] = W(jx, jz), deckY = SEA_Y + 1.1;
  const wood = mat(0x8a6a48, { roughness: 0.95 }), woodD = mat(0x5e4630, { roughness: 1 });
  const jg = new THREE.Group(); jg.userData.noWarp = true;
  add(G.boxGeo(110, 0.25, 3.4, 0), wood, rx + 55, deckY, rz, jg);                   // deck runs east over the water
  add(G.boxGeo(12, 0.25, 9, 0), wood, rx + 107, deckY, rz, jg);                     // T head
  for (let x = 4; x <= 111; x += 4) for (const s of [-1.6, 1.6]) add(G.cyl(0.16, 4.6, 6), woodD, rx + x, SEA_Y - 3.3, rz + s, jg, false);
  for (const s of [-4.3, 4.3]) for (let x = 102; x <= 112; x += 3.3) add(G.cyl(0.16, 4.6, 6), woodD, rx + x, SEA_Y - 3.3, rz + s, jg, false);
  for (const s of [-1.6, 1.6]) add(G.boxGeo(110, 0.1, 0.1, 0, false), woodD, rx + 55, deckY + 1.0, rz + s, jg, false);
  for (let x = 6; x <= 110; x += 8) for (const s of [-1.6, 1.6]) add(G.boxGeo(0.12, 1.0, 0.12, 0), woodD, rx + x, deckY + 0.1, rz + s, jg, false);
  // palms and huts along the sand (positions are logical, converted once)
  const pr = o.rnd(9191), nP = o.lowEnd ? 16 : 34;
  for (let i = 0; i < nP; i++) { const z = -420 + i * (840 / nP) + (pr() - 0.5) * 14, x = shoreX(z) - 70 + pr() * 22; if (Math.abs(z - jz) < 8) continue; const [px, py, pz] = W(x, z); const p = G.palmObj(1.3 + pr() * 0.5, 7000 + i, M); p.position.set(px, BASE + py - 0.1, pz); p.rotation.y = pr() * 6.28; p.rotation.z = 0.08 + pr() * 0.12; jg.add(p); }
  const thatch = mat(0xa8844e, { roughness: 1 });
  for (const z of [-60, 10, 95, 150]) { const x = shoreX(z) - 66, [hx, hy, hz] = W(x, z); add(G.boxGeo(4, 0.3, 4, 0), wood, hx, BASE + hy + 0.6, hz, jg); for (const [a, b] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) add(G.cyl(0.1, 3, 6), woodD, hx + a, BASE + hy, hz + b, jg, false); add(new THREE.ConeGeometry(3.6, 1.8, 4).rotateY(Math.PI / 4), thatch, hx, BASE + hy + 3.8, hz, jg); }
  scene.add(jg); bakeInto(jg, 0, 1e9);
  // boats: separate groups so they can bob on the swell
  const boats: { g: any; p: number; y: number }[] = [];
  const hullGeo = (() => { const g = new THREE.BoxGeometry(7, 1.2, 2.2, 6, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.abs(x) / 3.5, taper = 1 - Math.pow(t, 3) * 0.85; p.setZ(i, z * taper * (y < 0 ? 0.6 : 1)); p.setY(i, y + Math.pow(t, 2) * 0.45 * (y > 0 ? 1 : 0.5)); } g.computeVertexNormals(); return g; })();
  const hullC = [0x2f6db5, 0xc94b3b, 0x2f8a6a, 0xe0b441, 0xf2f2f2], br = o.rnd(4242);
  const spots: [number, number, number][] = [[96, 7, 0.2], [99, -7.5, -0.15], [70, 5, 1.7], [60, -5.5, 1.5], [30, 9, 0.6], [130, 30, 2.4], [115, -25, 0.9]];
  spots.forEach(([dx, dz, ry], i) => { const g = new THREE.Group(); g.userData.noWarp = true; const hm = mat(hullC[Math.floor(br() * hullC.length)], { roughness: 0.6 });
    add(hullGeo, hm, 0, 0.6, 0, g); add(G.boxGeo(7.05, 0.18, 2.3, 0, false), mat(0xf2f2ee), 0, 1.15, 0, g, false); add(G.boxGeo(6, 0.08, 1.4, 0, false), wood, 0, 1.05, 0, g, false);
    if (i % 2 === 0) { add(G.boxGeo(1.8, 1.3, 1.5, 0), mat(0xf3f1ea), -1.2, 1.1, 0, g); add(G.boxGeo(2.1, 0.12, 1.8, 0), hm, -1.2, 2.45, 0, g); }
    g.position.set(rx + 15 + dx, SEA_Y - 0.35, rz + dz); g.rotation.y = ry; scene.add(g); bakeInto(g, 0, 1e9); boats.push({ g, p: br() * 6.28, y: SEA_Y - 0.35 }); });

  console.log("[landmarks] masjid", Math.round(mx), Math.round(mz), "jeti", Math.round(jx), jz);
  return {
    mosque: [mx, mz], jetty: [jx, jz],
    update(t: number, night: number) {
      glow.emissiveIntensity = night * 3.2;
      for (const b of boats) { b.g.position.y = b.y + Math.sin(t * 1.1 + b.p) * 0.12; b.g.rotation.z = Math.sin(t * 0.9 + b.p) * 0.05; b.g.rotation.x = Math.sin(t * 0.7 + b.p * 2) * 0.03; }
    },
  };
}
