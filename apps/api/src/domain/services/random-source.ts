export type RandomSource = () => number;

export const RANDOM_SOURCE = 'RANDOM_SOURCE' as const;

export const systemRandom: RandomSource = () => Math.random();
