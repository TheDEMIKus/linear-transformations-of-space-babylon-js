import { toRad, eq, isZero } from './math.js';

export class Matrix3D {
  static identity() {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }

  static clone(m) {
    return m.map((row) => [...row]);
  }

  static apply(v, m) {
    return {
      x: m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z,
      y: m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z,
      z: m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z,
    };
  }

  static transformPoints(points, m) {
    return points.map((p) => this.apply(p, m));
  }

  // Порядок: multiply(step, current) применяет step ПОСЛЕ current
  static multiply(m1, m2) {
    const res = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        for (let k = 0; k < 3; k++) {
          res[i][j] += m1[i][k] * m2[k][j];
        }
      }
    }
    return res;
  }

  static determinant(m) {
    return (
      m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
      m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
      m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    );
  }

  static inverse(m) {
    const det = this.determinant(m);
    if (isZero(det)) return null;

    return [
      [
        (m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det,
        (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det,
        (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det,
      ],
      [
        (m[1][2] * m[2][0] - m[1][0] * m[2][2]) / det,
        (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det,
        (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det,
      ],
      [
        (m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det,
        (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / det,
        (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det,
      ],
    ];
  }

  static lerp(m1, m2, t) {
    return m1.map((row, i) => row.map((v, j) => v + (m2[i][j] - v) * t));
  }

  static rotateX(degree) {
    const rad = toRad(degree);
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ];
  }

  static rotateY(degree) {
    const rad = toRad(degree);
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ];
  }

  static rotateZ(degree) {
    const rad = toRad(degree);
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return [
      [c, -s, 0],
      [s, c, 0],
      [0, 0, 1],
    ];
  }

  static scale(sx, sy, sz) {
    return [
      [sx, 0, 0],
      [0, sy, 0],
      [0, 0, sz],
    ];
  }

  static reflect(axis) {
    const m = this.identity();
    if (axis === 'x') m[0][0] = -1;
    else if (axis === 'y') m[1][1] = -1;
    else if (axis === 'z') m[2][2] = -1;
    else throw new Error(`Неизвестная ось отражения: ${axis}`);
    return m;
  }

  static shear(kxy, kxz, kyz) {
    return [
      [1, kxy, kxz],
      [0, 1, kyz],
      [0, 0, 1],
    ];
  }
}

// Единый формат геометрии: { points: [{x, y, z}], edges: [[i, j]] }
export class Geometry3D {
  static createGrid3D(size = 4, step = 2) {
    const vals = [];
    for (let v = -size; v < size || eq(v, size); v += step) vals.push(v);
    const n = vals.length;
    const idx = (ix, iy, iz) => ix * n * n + iy * n + iz;

    const points = [];
    const edges = [];

    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        for (let iz = 0; iz < n; iz++) {
          points.push({ x: vals[ix], y: vals[iy], z: vals[iz] });
          const a = idx(ix, iy, iz);
          if (ix + 1 < n) edges.push([a, idx(ix + 1, iy, iz)]);
          if (iy + 1 < n) edges.push([a, idx(ix, iy + 1, iz)]);
          if (iz + 1 < n) edges.push([a, idx(ix, iy, iz + 1)]);
        }
      }
    }
    return { points, edges };
  }

  static createCube(size = 4) {
    const h = size / 2;
    const points = [
      { x: -h, y: -h, z: -h }, { x:  h, y: -h, z: -h },
      { x:  h, y:  h, z: -h }, { x: -h, y:  h, z: -h },
      { x: -h, y: -h, z:  h }, { x:  h, y: -h, z:  h },
      { x:  h, y:  h, z:  h }, { x: -h, y:  h, z:  h },
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    return { points, edges };
  }

  static createRandomCloud(count = 20, range = 4) {
    const rand = () => (Math.random() * 2 - 1) * range;
    const points = Array.from({ length: count }, () => ({
      x: rand(),
      y: rand(),
      z: rand(),
    }));
    return { points, edges: [] };
  }

  static tetrahedraToEdges(tetrahedra) {
    const seen = new Set();
    const edges = [];
    const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];

    for (const tet of tetrahedra) {
      for (const [p, q] of pairs) {
        const i = Math.min(tet[p], tet[q]);
        const j = Math.max(tet[p], tet[q]);
        const key = `${i}_${j}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([i, j]);
        }
      }
    }
    return edges;
  }
}