import { Rng } from "@rw365/shared";

/** Static town layout (fixed seed, independent of world seed). Coordinates in metres, world 400x400. */
export const WORLD = 400;
export const GRID = [50, 150, 250, 350];
export const ROAD_W = 8;
export const SITE = { x: 200, y: 200, w: 26, d: 22 };
export const GATE = { x: 184, y: 200 };
export const DEPOT = { x: 50, y: 50 };            // truck start (road junction); warehouse drawn beside it
export const TOWN_HALL = { x: 350, y: 350 };       // inspector start
export const TRUCK_PATH: [number, number][] = [[50, 50], [50, 150], [150, 150], [150, 200], [184, 200]];

export interface Lot { x: number; y: number; kind: "house" | "shop" | "empty"; w: number; d: number; h: number; color: number }
const COLORS = [0xe8d8b5, 0xd9c3a0, 0xf0e6d2, 0xc9d8c5, 0xe3c7c0, 0xcfd8e3];

let cache: Lot[] | null = null;
export function getLots(): Lot[] {
  if (cache) return cache;
  const r = new Rng(777); const lots: Lot[] = [];
  for (const cx of [100, 200, 300]) for (const cy of [100, 200, 300]) {
    if (cx === 200 && cy === 200) continue; // construction block
    for (const [ox, oy] of [[-30, -24], [0, -24], [30, -24], [-30, 24], [0, 24], [30, 24]]) {
      const q = r.next();
      const kind = q < 0.07 ? "shop" : q < 0.40 ? "empty" : "house";
      lots.push({ x: cx + ox, y: cy + oy, kind, w: kind === "shop" ? 16 : 11, d: kind === "shop" ? 14 : 9,
        h: kind === "shop" ? 7 : 4.5 + r.int(2), color: kind === "shop" ? 0x9fb8d8 : COLORS[r.int(COLORS.length)] });
    }
  }
  for (const i of [4, 22, 40]) { const l = lots[i]; if (l.kind !== "shop") { l.kind = "shop"; l.w = 16; l.d = 14; l.h = 7; l.color = 0x9fb8d8; } } // guarantee commercial areas
  cache = lots; return lots;
}
