import type { Rng } from "@rw365/shared";
import type { SimClock } from "./clock";

export enum Wx { Clear = 0, Cloudy = 1, Rain = 2, Heavy = 3 }

/** Seeded tropical-style weather: afternoon rain bias. Evaluated every 30 sim-minutes. */
export class Weather {
  cond: Wx = Wx.Clear;
  intensity = 0;          // 0..1 smoothed, used by visuals
  rainMinutes = 0;
  step(c: SimClock, rng: Rng): void {
    if (c.tick % 30 === 0) {
      const h = c.hour, pm = h >= 14 && h < 19;
      const u = rng.next();
      switch (this.cond) {
        case Wx.Clear: this.cond = u < (pm ? 0.10 : 0.015) ? Wx.Rain : u < 0.12 ? Wx.Cloudy : Wx.Clear; break;
        case Wx.Cloudy: this.cond = u < (pm ? 0.20 : 0.04) ? Wx.Rain : u < 0.30 ? Wx.Clear : Wx.Cloudy; break;
        case Wx.Rain: this.cond = u < 0.12 ? Wx.Heavy : u < 0.30 ? Wx.Cloudy : Wx.Rain; break;
        case Wx.Heavy: this.cond = u < 0.35 ? Wx.Rain : Wx.Heavy; break;
      }
    }
    const target = this.cond === Wx.Heavy ? 1 : this.cond === Wx.Rain ? 0.55 : 0;
    this.intensity += (target - this.intensity) * 0.05;
    if (this.cond >= Wx.Rain) this.rainMinutes++;
  }
}
