/**
 * Rigid 3D transforms as 3x4 matrices [r00 r01 r02 tx | r10 r11 r12 ty | r20 r21 r22 tz].
 * Units are millimetres. The sheet lies in the z = 0 plane, the viewer looks down from +z.
 */
export type Vec3 = [number, number, number];
export type Mat = [number, number, number, number, number, number, number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** a ∘ b : apply b first, then a. */
export function mul(a: Mat, b: Mat): Mat {
  const o = new Array(12) as Mat;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
    }
    o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
  }
  return o;
}

export function apply(m: Mat, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}

/** Rotate a direction (no translation). */
export function applyDir(m: Mat, v: Vec3): Vec3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
}

export function translate(x: number, y: number, z: number): Mat {
  return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
}

/**
 * Rotation by `angle` radians about the line through `p` with direction `dir` (right-hand rule).
 */
export function rotateAbout(p: Vec3, dir: Vec3, angle: number): Mat {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  const [x, y, z] = [dir[0] / len, dir[1] / len, dir[2] / len];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const r: Mat = [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0,
  ];
  // T(p) R T(-p)
  return mul(translate(p[0], p[1], p[2]), mul(r, translate(-p[0], -p[1], -p[2])));
}

export const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
