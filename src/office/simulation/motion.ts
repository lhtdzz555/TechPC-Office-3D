// Fast-forward the clock more than the visible city, to preserve legible steps and turns.
export function motionScale(speed:number) {
  return Math.min(2.6,1+(speed>2?Math.log2(speed)*0.35:0));
}
