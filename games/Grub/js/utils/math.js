export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const TAU = Math.PI * 2;
