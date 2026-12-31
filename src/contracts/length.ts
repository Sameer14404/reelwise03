/** Video lengths a creator can pick. */
export const TARGET_SECONDS = [30, 60, 90] as const;
export type TargetSeconds = (typeof TARGET_SECONDS)[number];

export const isTargetSeconds = (n: number): n is TargetSeconds => (TARGET_SECONDS as readonly number[]).includes(n);
