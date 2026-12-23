import type { Point } from '../navigation/pathfinding';

export function breakSpot(index: number): Point {
  const slot = Math.floor(index / 2);
  // Keep a continuous clear aisle in front of the coffee bar and alongside the sofa.
  const pantry: Point[] = [[-14.76,-2.01],[-11.65,-1.56],[-9.0,-1.43],
    [-14.4,-3.67],[-13.42,-3.67],[-12.44,-3.67],[-11.46,-3.67],[-10.48,-3.67],[-9.5,-3.67]];
  const lounge: Point[] = [[-21.36,1.61],[-21.36,2.63],[-21.36,3.65],[-21.36,4.43],
    [-19.86,5.61],[-18.97,5.61],[-18.08,5.61],[-17.19,5.61],[-16.3,5.61]];
  return (index % 2 === 0 ? pantry : lounge)[slot];
}

