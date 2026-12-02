import { fmt, isZero } from './math.js';

export function createUI({ algorithms, onChange, onReset, onClear }) {
  const select = document.getElementById('algo');
  const historyBox = document.getElementById('history');
  const countEl = document.getElementById('count');
  const matrixEl = document.getElementById('matrix-values');
  const detEl = document.getElementById('det');
  const statusEl = document.getElementById('status');

  const algoMap = new Map(algorithms.map((a) => [a.name, a]));

  let ops = [];
  let nextId = 1;
  let dragIndex = null;

  function setStatus(text, type = 'info') {
    statusEl.textContent = text;
    statusEl.className = type; // info | ok | error
  }

  function setCount(points, edges = 0, tets = 0) {
    countEl.textContent = `Точек: ${points} · Рёбер: ${edges} · Тетраэдров: ${tets}`;
  }

  function setMatrixInfo(matrix, det) {
    matrixEl.textContent = matrix
      .map((row) => row.map((v) => fmt(v).padStart(8)).join(' '))
      .join('\n');

    if (isZero(det)) {
      detEl.textContent = `det = ${fmt(0)} (вырожденная)`;
      detEl.className = 'warn';
    } else if (det < 0) {
      detEl.textContent = `det = ${fmt(det)} (инверсия ориентации)`;
      detEl.className = 'invert';
    } else {
      detEl.textContent = `det = ${fmt(det)}`;
      detEl.className = '';
    }
  }

  function safe(fn) {
    try {
      fn();
    } catch (e) {
      setStatus(e.message, 'error');
    }
  }

  function createDefaultParams(algo) {
    const params = {};
    for (const p of algo.params || []) {
      params[p.id] = p.type === 'matrix'
        ? p.value.map((row) => [...row])
        : p.value;
    }
    return params;
  }

  function emit(animate, reason = '') {
    safe(() => onChange(ops, { animate, reason }));
  }

  function addOperation(algoName) {
    const algo = algoMap.get(algoName);
    if (!algo) return;
    ops.push({
      id: nextId++,
      algoName: algo.name,
      enabled: true,
      params: createDefaultParams(algo),
    });
    renderHistory();
    historyBox.scrollTop = historyBox.scrollHeight;
    emit(true, `Добавлено: ${algo.title}`);
  }

  function moveOperation(from, to) {
    if (to < 0 || to >= ops.length || from === to) return;
    const [moved] = ops.splice(from, 1);
    ops.splice(to, 0, moved);
    renderHistory();
    emit(true, 'Порядок операций изменён');
  }

  function removeOperation(index) {
    const [removed] = ops.splice(index, 1);
    const title = algoMap.get(removed.algoName)?.title || '';
    renderHistory();
    emit(true, `Удалено: ${title}`);
  }

  function buildParamControls(op, algo) {
    const box = document.createElement('div');
    box.className = 'op-params';

    for (const p of algo.params || []) {
      if (p.type === 'matrix') {
        const grid = document.createElement('div');
        grid.className = 'matrix-grid';
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const inp = document.createElement('input');
            inp.type = 'number';
            inp.step = 'any';
            inp.value = op.params[p.id][r][c];
            inp.addEventListener('input', () => {
              const v = parseFloat(inp.value);
              if (!Number.isFinite(v)) {
                inp.classList.add('invalid');
                setStatus('Заполните ячейку матрицы числом', 'error');
                return;
              }
              inp.classList.remove('invalid');
              op.params[p.id][r][c] = v;
              emit(false, 'Матрица обновлена');
            });
            grid.appendChild(inp);
          }
        }
        box.appendChild(grid);
        continue;
      }

      if (p.type === 'select') {
        const row = document.createElement('label');
        row.className = 'op-param-row';

        const label = document.createElement('span');
        label.textContent = p.label;

        const field = document.createElement('select');
        for (const opt of p.options) {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt;
          field.appendChild(o);
        }
        field.value = op.params[p.id];
        field.addEventListener('change', () => {
          op.params[p.id] = field.value;
          emit(true, `${algo.title}: ось ${field.value}`);
        });

        row.append(label, field);
        box.appendChild(row);
        continue;
      }

      // Числовой параметр с живым ползунком + точным полем ввода
      const row = document.createElement('div');
      row.className = 'op-param-slider';

      const label = document.createElement('span');
      label.className = 'param-label';
      label.textContent = p.label;

      let range = null;
      if (p.min !== undefined && p.max !== undefined) {
        range = document.createElement('input');
        range.type = 'range';
        range.min = p.min;
        range.max = p.max;
        range.step = p.step ?? 'any';
        range.value = Math.min(p.max, Math.max(p.min, op.params[p.id]));
      }

      const num = document.createElement('input');
      num.type = 'number';
      num.step = p.step ?? 'any';
      num.value = op.params[p.id];

      const unit = document.createElement('span');
      unit.className = 'unit';
      unit.textContent = p.unit || '';

      if (range) {
        range.addEventListener('input', () => {
          const v = parseFloat(range.value);
          num.value = v;
          num.classList.remove('invalid');
          op.params[p.id] = v;
          emit(false, `${algo.title}: ${p.label} = ${v}${p.unit || ''}`);
        });
      }

      num.addEventListener('input', () => {
        const v = parseFloat(num.value);
        if (!Number.isFinite(v)) {
          num.classList.add('invalid');
          setStatus('Введите число в поле параметра', 'error');
          return;
        }
        num.classList.remove('invalid');
        op.params[p.id] = v;
        if (range) range.value = Math.min(p.max, Math.max(p.min, v));
        emit(false, `${algo.title}: ${p.label} = ${v}${p.unit || ''}`);
      });

      row.append(label);
      if (range) row.append(range);
      row.append(num, unit);
      box.appendChild(row);
    }

    return box;
  }

  function renderHistory() {
    historyBox.innerHTML = '';

    if (ops.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent = 'Нет операций — нажмите «+ Добавить»';
      historyBox.appendChild(empty);
      return;
    }

    ops.forEach((op, index) => {
      const algo = algoMap.get(op.algoName);
      const card = document.createElement('div');
      card.className = `op-card${op.enabled ? '' : ' disabled'}`;

      const head = document.createElement('div');
      head.className = 'op-head';

      // Ручка перетаскивания (включает draggable только при захвате, чтобы не мешать ползункам)
      const dragHandle = document.createElement('span');
      dragHandle.className = 'op-drag';
      dragHandle.textContent = '⋮⋮';
      dragHandle.title = 'Перетащите для смены порядка';
      dragHandle.addEventListener('pointerdown', () => { card.draggable = true; });
      dragHandle.addEventListener('pointerup', () => { card.draggable = false; });
      dragHandle.addEventListener('pointercancel', () => { card.draggable = false; });

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'op-toggle';
      chk.checked = op.enabled;
      chk.title = 'Включить / отключить операцию';
      chk.addEventListener('change', () => {
        op.enabled = chk.checked;
        card.classList.toggle('disabled', !op.enabled);
        emit(true, `${algo.title}: ${op.enabled ? 'включено' : 'отключено'}`);
      });

      const title = document.createElement('span');
      title.className = 'op-title';
      title.textContent = `${index + 1}. ${algo.title}`;

      const actions = document.createElement('div');
      actions.className = 'op-actions';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.textContent = '↑';
      btnUp.title = 'Выше';
      btnUp.disabled = index === 0;
      btnUp.onclick = () => moveOperation(index, index - 1);

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.textContent = '↓';
      btnDown.title = 'Ниже';
      btnDown.disabled = index === ops.length - 1;
      btnDown.onclick = () => moveOperation(index, index + 1);

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'op-del';
      btnDel.textContent = '×';
      btnDel.title = 'Удалить';
      btnDel.onclick = () => removeOperation(index);

      actions.append(btnUp, btnDown, btnDel);
      head.append(dragHandle, chk, title, actions);

      // Drag-and-Drop события карточки
      card.addEventListener('dragstart', (e) => {
        dragIndex = index;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (dragIndex !== null && dragIndex !== index) {
          card.classList.add('drag-over');
        }
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-over');
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-over');
        if (dragIndex !== null && dragIndex !== index) {
          moveOperation(dragIndex, index);
        }
      });

      card.addEventListener('dragend', () => {
        card.draggable = false;
        card.classList.remove('dragging');
        dragIndex = null;
      });

      card.append(head, buildParamControls(op, algo));
      historyBox.appendChild(card);
    });
  }

  function clearHistory() {
    ops = [];
    renderHistory();
  }

  for (const a of algorithms) {
    const o = document.createElement('option');
    o.value = a.name;
    o.textContent = a.title;
    select.appendChild(o);
  }

  document.getElementById('btn-add').onclick = () => addOperation(select.value);
  document.getElementById('btn-reset').onclick = () => safe(() => {
    clearHistory();
    onReset();
  });
  document.getElementById('btn-clear').onclick = () => safe(() => {
    clearHistory();
    onClear();
  });

  renderHistory();
  setStatus('Добавьте операции — сцена обновляется в реальном времени');

  return { setStatus, setCount, setMatrixInfo, clearHistory };
}