import { isZero, eq } from './math.js';

// Строит тетраэдр и считает центр и квадрат радиуса описанной сферы.
// Возвращает null, если 4 точки лежат в одной плоскости (вырожденный тетраэдр).
function makeTetrahedron(a, b, c, d, pts) {
  const p0 = pts[a];
  const p1 = pts[b];
  const p2 = pts[c];
  const p3 = pts[d];

  const bx = p1.x - p0.x, by = p1.y - p0.y, bz = p1.z - p0.z;
  const cx = p2.x - p0.x, cy = p2.y - p0.y, cz = p2.z - p0.z;
  const dx = p3.x - p0.x, dy = p3.y - p0.y, dz = p3.z - p0.z;

  // c × d
  const cdx = cy * dz - cz * dy;
  const cdy = cz * dx - cx * dz;
  const cdz = cx * dy - cy * dx;

  const denom = 2 * (bx * cdx + by * cdy + bz * cdz);
  if (isZero(denom)) return null;

  // d × b
  const dbx = dy * bz - dz * by;
  const dby = dz * bx - dx * bz;
  const dbz = dx * by - dy * bx;

  // b × c
  const bcx = by * cz - bz * cy;
  const bcy = bz * cx - bx * cz;
  const bcz = bx * cy - by * cx;

  const b2 = bx * bx + by * by + bz * bz;
  const c2 = cx * cx + cy * cy + cz * cz;
  const d2 = dx * dx + dy * dy + dz * dz;

  const ux = (b2 * cdx + c2 * dbx + d2 * bcx) / denom;
  const uy = (b2 * cdy + c2 * dby + d2 * bcy) / denom;
  const uz = (b2 * cdz + c2 * dbz + d2 * bcz) / denom;

  return {
    v: [a, b, c, d],
    cx: p0.x + ux,
    cy: p0.y + uy,
    cz: p0.z + uz,
    r2: ux * ux + uy * uy + uz * uz,
  };
}

/**
 * 3D-триангуляция Делоне (алгоритм Бойера — Ватсона).
 * @param {{x: number, y: number, z: number}[]} points
 * @returns {number[][]} массив тетраэдров [[i0, i1, i2, i3], ...]
 */
export function delaunay3D(points) {
  if (points.length < 4) return [];

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (p.z > maxZ) maxZ = p.z;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const m = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1) * 3;

  // Супер-тетраэдр, гарантированно содержащий все точки
  const n = points.length;
  const pts = [
    ...points,
    { x: cx - 2 * m,  y: cy - 2 * m,  z: cz - 2 * m },
    { x: cx + 10 * m, y: cy - 2 * m,  z: cz - 2 * m },
    { x: cx - 2 * m,  y: cy + 10 * m, z: cz - 2 * m },
    { x: cx - 2 * m,  y: cy - 2 * m,  z: cz + 10 * m },
  ];

  let tetrahedra = [makeTetrahedron(n, n + 1, n + 2, n + 3, pts)];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const bad = [];
    const good = [];

    for (const tet of tetrahedra) {
      const dx = p.x - tet.cx;
      const dy = p.y - tet.cy;
      const dz = p.z - tet.cz;
      const dist2 = dx * dx + dy * dy + dz * dz;
      if (dist2 < tet.r2 && !eq(dist2, tet.r2)) {
        bad.push(tet);
      } else {
        good.push(tet);
      }
    }

    const faceMap = new Map();
    for (const tet of bad) {
      const [a, b, c, d] = tet.v;
      const faces = [
        [a, b, c],
        [a, b, d],
        [a, c, d],
        [b, c, d],
      ];
      for (const f of faces) {
        const key = [...f].sort((x, y) => x - y).join('_');
        const entry = faceMap.get(key);
        if (entry) {
          entry.count++;
        } else {
          faceMap.set(key, { face: f, count: 1 });
        }
      }
    }

    tetrahedra = good;
    for (const { face, count } of faceMap.values()) {
      if (count !== 1) continue;
      const next = makeTetrahedron(face[0], face[1], face[2], i, pts);
      if (next) tetrahedra.push(next);
    }
  }

  return tetrahedra
    .filter((tet) => tet.v.every((idx) => idx < n))
    .map((tet) => tet.v);
}