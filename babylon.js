import * as BABYLON from '@babylonjs/core';
import { toRad, eq } from './math.js';
import { Matrix3D, Geometry3D } from './functions.js';
import { createUI } from './ui.js';
import { delaunay3D } from './delaunay.js';

export const PALETTE = {
  canvasLight: '#EBF1F8',
  canvasDark: '#0B1120',
  textNavy: '#1E293B',
  slateMuted: '#475569',
  rubyRed: '#D93848',
  deepBlue: '#2563EB',
  sapphireBlue: '#1D4ED8',
  emeraldGreen: '#2F9E68',
  amberGold: '#EAB308',
  planeSkyBlue: '#60A5FA',
  planeAmber: '#F59E0B',
  gridGray: '#94A3B8',
  charcoal: '#334155',
};

const hexToColor3 = (hex) => BABYLON.Color3.FromHexString(hex);
const hexToColor4 = (hex, alpha = 1) => BABYLON.Color4.FromColor3(hexToColor3(hex), alpha);

const canvas = document.getElementById('renderCanvas');
const engine = new BABYLON.Engine(canvas, true);

const algorithms = [
  {
    name: 'rotateX',
    title: 'Поворот вокруг X',
    params: [{ id: 'angle', label: 'Угол', unit: '°', value: 45, min: -180, max: 180, step: 1 }],
    matrix: (p) => Matrix3D.rotateX(p.angle),
  },
  {
    name: 'rotateY',
    title: 'Поворот вокруг Y',
    params: [{ id: 'angle', label: 'Угол', unit: '°', value: 45, min: -180, max: 180, step: 1 }],
    matrix: (p) => Matrix3D.rotateY(p.angle),
  },
  {
    name: 'rotateZ',
    title: 'Поворот вокруг Z',
    params: [{ id: 'angle', label: 'Угол', unit: '°', value: 45, min: -180, max: 180, step: 1 }],
    matrix: (p) => Matrix3D.rotateZ(p.angle),
  },
  {
    name: 'scale',
    title: 'Масштабирование',
    params: [
      { id: 'sx', label: 'X', unit: '×', value: 1.5, min: -3, max: 3, step: 0.1 },
      { id: 'sy', label: 'Y', unit: '×', value: 1, min: -3, max: 3, step: 0.1 },
      { id: 'sz', label: 'Z', unit: '×', value: 1, min: -3, max: 3, step: 0.1 },
    ],
    matrix: (p) => Matrix3D.scale(p.sx, p.sy, p.sz),
  },
  {
    name: 'reflect',
    title: 'Отражение',
    params: [{ id: 'axis', label: 'Ось', type: 'select', options: ['x', 'y', 'z'], value: 'x' }],
    matrix: (p) => Matrix3D.reflect(p.axis),
  },
  {
    name: 'shear',
    title: 'Сдвиг (shear)',
    params: [
      { id: 'kxy', label: 'kxy', value: 0.5, min: -2, max: 2, step: 0.1 },
      { id: 'kxz', label: 'kxz', value: 0, min: -2, max: 2, step: 0.1 },
      { id: 'kyz', label: 'kyz', value: 0, min: -2, max: 2, step: 0.1 },
    ],
    matrix: (p) => Matrix3D.shear(p.kxy, p.kxz, p.kyz),
  },
  {
    name: 'custom',
    title: 'Матрица 3×3',
    params: [{ id: 'm', type: 'matrix', value: Matrix3D.identity() }],
    matrix: (p) => p.m,
  },
];

const algoMap = new Map(algorithms.map((a) => [a.name, a]));

// Стандартное освещение сцены
function setupLighting(scene) {
  const light_hemispheric = new BABYLON.HemisphericLight(
    'light_hemispheric',
    new BABYLON.Vector3(0, 1, 0),
    scene
  );
  light_hemispheric.intensity = 0.5;
  light_hemispheric.diffuse = new BABYLON.Color3(1, 1, 1);
  light_hemispheric.groundColor = new BABYLON.Color3(0.5, 0.5, 0.5);

  const light_directional = new BABYLON.DirectionalLight(
    'light_directional',
    new BABYLON.Vector3(-1, -2, -1),
    scene
  );
  light_directional.intensity = 0.7;
  light_directional.diffuse = new BABYLON.Color3(1, 1, 1);
}

// Статичные оси координат в цветах палитры
function createAxes(scene, len = 10) {
  const axes = [
    { to: new BABYLON.Vector3(len, 0, 0), color: hexToColor3(PALETTE.rubyRed) },
    { to: new BABYLON.Vector3(0, len, 0), color: hexToColor3(PALETTE.emeraldGreen) },
    { to: new BABYLON.Vector3(0, 0, len), color: hexToColor3(PALETTE.sapphireBlue) },
  ];
  for (const a of axes) {
    const line = BABYLON.MeshBuilder.CreateLines('axis', {
      points: [BABYLON.Vector3.Zero(), a.to],
    }, scene);
    line.color = a.color;
  }
}

// Базисная координатная сетка (XZ)
function createFloorGrid(scene, size = 10, step = 2) {
  const lines = [];
  for (let v = -size; v < size || eq(v, size); v += step) {
    lines.push([new BABYLON.Vector3(-size, 0, v), new BABYLON.Vector3(size, 0, v)]);
    lines.push([new BABYLON.Vector3(v, 0, -size), new BABYLON.Vector3(v, 0, size)]);
  }
  const mesh = BABYLON.MeshBuilder.CreateLineSystem('floorGrid', { lines }, scene);
  mesh.color = hexToColor3(PALETTE.gridGray);
  mesh.alpha = 0.45;
  return mesh;
}

// Контейнер объекта: точки (rubyRed) и рёбра (deepBlue)
function createTransformableObject(scene, {
  lineHex = PALETTE.deepBlue,
  pointHex = PALETTE.rubyRed,
  pointSize = 0.24,
} = {}) {
  let geometry = { points: [], edges: [] };
  let lineMesh = null;

  const dotMesh = BABYLON.MeshBuilder.CreateSphere('vertex', { diameter: pointSize, segments: 12 }, scene);
  const dotMat = new BABYLON.StandardMaterial('vertexMat', scene);
  dotMat.diffuseColor = hexToColor3(pointHex);
  dotMat.specularColor = new BABYLON.Color3(0.25, 0.25, 0.25);
  dotMesh.material = dotMat;
  dotMesh.isVisible = false;
  dotMesh.alwaysSelectAsActiveMesh = true;

  function buildLines(points, edges) {
    return edges.map(([i, j]) => [
      new BABYLON.Vector3(points[i].x, points[i].y, points[i].z),
      new BABYLON.Vector3(points[j].x, points[j].y, points[j].z),
    ]);
  }

  function updatePoints(points) {
    if (!points.length) {
      dotMesh.isVisible = false;
      return;
    }
    const buf = new Float32Array(points.length * 16);
    for (let i = 0; i < points.length; i++) {
      const o = i * 16;
      buf[o] = 1; buf[o + 5] = 1; buf[o + 10] = 1; buf[o + 15] = 1;
      buf[o + 12] = points[i].x;
      buf[o + 13] = points[i].y;
      buf[o + 14] = points[i].z;
    }
    dotMesh.thinInstanceSetBuffer('matrix', buf, 16, false);
    dotMesh.isVisible = true;
  }

  function applyMatrix(matrix) {
    const transformed = Matrix3D.transformPoints(geometry.points, matrix);
    updatePoints(transformed);

    if (geometry.edges.length) {
      const lines = buildLines(transformed, geometry.edges);
      if (!lineMesh) {
        lineMesh = BABYLON.MeshBuilder.CreateLineSystem('objectLines', { lines, updatable: true }, scene);
        lineMesh.color = hexToColor3(lineHex);
        lineMesh.alwaysSelectAsActiveMesh = true;
      } else {
        BABYLON.MeshBuilder.CreateLineSystem('objectLines', { lines, instance: lineMesh }, scene);
      }
    }
    return transformed;
  }

  function setGeometry(newGeometry, matrix = Matrix3D.identity()) {
    if (lineMesh) {
      lineMesh.dispose();
      lineMesh = null;
    }
    geometry = newGeometry || { points: [], edges: [] };
    applyMatrix(matrix);
  }

  function clear() {
    setGeometry({ points: [], edges: [] });
  }

  return {
    setGeometry,
    applyMatrix,
    clear,
    getPointCount: () => geometry.points.length,
    getEdgeCount: () => geometry.edges.length,
    isEmpty: () => geometry.points.length === 0,
  };
}

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Итоговая матрица цепочки: операция 1 применяется первой, далее 2, 3...
function composePipeline(ops) {
  let total = Matrix3D.identity();
  for (const op of ops) {
    if (!op.enabled) continue;
    const algo = algoMap.get(op.algoName);
    if (!algo) continue;
    total = Matrix3D.multiply(algo.matrix(op.params), total);
  }
  return total;
}

function createScene() {
  const scene = new BABYLON.Scene(engine);
  let isDark = false;

  const camera = new BABYLON.ArcRotateCamera(
    'camera',
    toRad(45),
    toRad(60),
    18,
    BABYLON.Vector3.Zero(),
    scene
  );
  camera.attachControl(canvas, true);
  camera.wheelPrecision = 20;
  camera.minZ = 0.1;

  setupLighting(scene);
  createFloorGrid(scene, 10, 2);
  createAxes(scene, 10);

  const targetObject = createTransformableObject(scene);

  let currentMatrix = Matrix3D.identity();
  let displayMatrix = Matrix3D.identity();
  let currentTets = 0;
  let lastGeometry = null;
  let anim = null;

  function applyTheme(dark) {
    isDark = dark;
    document.body.classList.toggle('dark', isDark);
    scene.clearColor = hexToColor4(isDark ? PALETTE.canvasDark : PALETTE.canvasLight, 1);
    const btn = document.getElementById('btn-theme');
    if (btn) btn.textContent = isDark ? 'Светлая тема' : 'Тёмная тема';
  }

  function buildDelaunay(count = 20, range = 4) {
    const { points } = Geometry3D.createRandomCloud(count, range);
    const tetrahedra = delaunay3D(points);
    const edges = Geometry3D.tetrahedraToEdges(tetrahedra);
    return { points, edges, tetCount: tetrahedra.length };
  }

  function setTargetMatrix(nextMatrix, animate = false, duration = 350) {
    currentMatrix = Matrix3D.clone(nextMatrix);
    if (!animate) {
      anim = null;
      displayMatrix = Matrix3D.clone(nextMatrix);
      targetObject.applyMatrix(displayMatrix);
      return;
    }
    anim = {
      from: Matrix3D.clone(displayMatrix),
      to: Matrix3D.clone(nextMatrix),
      start: performance.now(),
      duration,
    };
  }

  scene.onBeforeRenderObservable.add(() => {
    if (!anim) return;
    const raw = Math.min((performance.now() - anim.start) / anim.duration, 1);
    displayMatrix = Matrix3D.lerp(anim.from, anim.to, easeInOut(raw));
    targetObject.applyMatrix(displayMatrix);
    if (raw > 1 || eq(raw, 1)) anim = null;
  });

  const ui = createUI({
    algorithms,

    onChange(ops, { animate, reason }) {
      if (targetObject.isEmpty()) {
        loadGeometry(lastGeometry || buildDelaunay());
      }
      const next = composePipeline(ops);
      setTargetMatrix(next, animate);
      ui.setCount(targetObject.getPointCount(), targetObject.getEdgeCount(), currentTets);
      ui.setMatrixInfo(next, Matrix3D.determinant(next));
      ui.setStatus(reason || 'Обновлено', 'ok');
    },

    onReset() {
      if (targetObject.isEmpty()) {
        loadGeometry(lastGeometry || buildDelaunay());
      }
      const id = Matrix3D.identity();
      setTargetMatrix(id, true);
      ui.setCount(targetObject.getPointCount(), targetObject.getEdgeCount(), currentTets);
      ui.setMatrixInfo(id, 1);
      ui.setStatus('История сброшена к единичной матрице');
    },

    onClear() {
      anim = null;
      targetObject.clear();
      currentMatrix = Matrix3D.identity();
      displayMatrix = Matrix3D.identity();
      ui.setCount(0, 0, 0);
      ui.setMatrixInfo(currentMatrix, 1);
      ui.setStatus('Сцена очищена');
    },
  });

  function loadGeometry(geometry) {
    lastGeometry = geometry;
    currentTets = geometry.tetCount ?? 0;
    targetObject.setGeometry(geometry, displayMatrix);
    ui.setCount(targetObject.getPointCount(), targetObject.getEdgeCount(), currentTets);
    ui.setMatrixInfo(currentMatrix, Matrix3D.determinant(currentMatrix));
  }

  const countInput = document.getElementById('cloud-count');
  document.getElementById('btn-delaunay').onclick = () => {
    const n = Math.min(500, Math.max(4, parseInt(countInput.value, 10) || 20));
    countInput.value = n;
    loadGeometry(buildDelaunay(n, 4));
    ui.setStatus(`Построена триангуляция Делоне (${n} точек)`, 'ok');
  };

  document.getElementById('btn-theme').onclick = () => applyTheme(!isDark);

  applyTheme(false);
  loadGeometry(buildDelaunay(20, 4));

  return { scene, loadGeometry, applyTheme, getCurrentMatrix: () => Matrix3D.clone(currentMatrix) };
}

export const app = createScene();
engine.runRenderLoop(() => app.scene.render());
window.addEventListener('resize', () => engine.resize());