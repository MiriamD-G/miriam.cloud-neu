// nodeCount slider: min=2, max=18 → quadratische Werte 4 bis 324
document.getElementById("nodeCount").oninput = function () {
  const sliderValue = parseInt(this.value);
  const squareValue = sliderValue * sliderValue;
  document.getElementById("nodeCountValue").textContent = squareValue;
};
document.getElementById("jitter").oninput = function () {
  document.getElementById("jitterValue").textContent = this.value;
};
document.getElementById("pointRadius").oninput = function () {
//   document.getElementById("pointRadiusValue").textContent = this.value;
};
document.getElementById("strokeWidth").oninput = function () {
//   document.getElementById("strokeWidthValue").textContent = this.value;
};

const WIDTH = 900;
const HEIGHT = 900;
const MARGIN = 20;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function generateHexGrid(numPoints) {
  // For perfect square numPoints, create a n×n hexagonal grid
  const n = Math.sqrt(numPoints);
  const rows = n;
  const cols = n;

  const availableW = WIDTH - 2 * MARGIN;
  const availableH = HEIGHT - 2 * MARGIN;

  // Hexagonal spacing: dx horizontally, dy vertically (√3/2 ratio)
  const dx = availableW / (cols - 0.5);
  const dy = availableH / (rows - 1);

  const positions = [];
  const jitterAmount = parseFloat(document.getElementById("jitter").value);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Odd rows are offset by dx/2 horizontally
      let x = MARGIN + c * dx + (r % 2 === 1 ? dx / 2 : 0);
      let y = MARGIN + r * dy;

      x += (Math.random() - 0.5) * 2 * jitterAmount;
      y += (Math.random() - 0.5) * 2 * jitterAmount;

      x = clamp(x, MARGIN, WIDTH - MARGIN);
      y = clamp(y, MARGIN, HEIGHT - MARGIN);

      positions.push([x, y]);
    }
  }

  return positions;
}

function buildHexEdges(positions, rows, cols) {
  const edges = new Set();

  const gridIndex = (r, c, cols) => r * cols + c;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = gridIndex(r, c, cols);
      if (i >= positions.length) continue;

      const neighbors = [];
      neighbors.push([r, c - 1], [r, c + 1], [r - 1, c], [r + 1, c]);
      if (r % 2 === 0) {
        neighbors.push([r - 1, c - 1], [r + 1, c - 1]);
      } else {
        neighbors.push([r - 1, c + 1], [r + 1, c + 1]);
      }

      for (const [nr, nc] of neighbors) {
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const j = gridIndex(nr, nc, cols);
          if (j < positions.length) {
            const a = Math.min(i, j);
            const b = Math.max(i, j);
            edges.add(`${a},${b}`);
          }
        }
      }
    }
  }

  return edges;
}

function isBorderPoint(idx, positions) {
  const [x, y] = positions[idx];
  const borderDist = 80;
  return (
    x < MARGIN + borderDist ||
    x > WIDTH - MARGIN - borderDist ||
    y < MARGIN + borderDist ||
    y > HEIGHT - MARGIN - borderDist
  );
}

function crossesAny(i, j, positions, edges) {
  const [x1, y1] = positions[i];
  const [x2, y2] = positions[j];

  for (const edgeKey of edges) {
    const [a, b] = edgeKey.split(",").map(Number);
    if (a === i || a === j || b === i || b === j) continue;

    const [x3, y3] = positions[a];
    const [x4, y4] = positions[b];

    if (segmentsIntersect([x1, y1], [x2, y2], [x3, y3], [x4, y4])) {
      return true;
    }
  }

  return false;
}

function fillEdges(positions, edges) {
  const borderPoints = new Set();
  for (let i = 0; i < positions.length; i++) {
    if (isBorderPoint(i, positions)) {
      borderPoints.add(i);
    }
  }

  function getDegrees() {
    const deg = {};
    for (let i = 0; i < positions.length; i++) deg[i] = 0;
    for (const edgeKey of edges) {
      const [a, b] = edgeKey.split(",").map(Number);
      deg[a]++;
      deg[b]++;
    }
    return deg;
  }

  // determine bottom-left / bottom-right indices to forbid that long wrap edge
  const n = Math.round(Math.sqrt(positions.length));
  const bottomLeftIdx = (n - 1) * n;
  const bottomRightIdx = positions.length - 1;

  // fixed corner points (must never be connected to each other)
  const fixedCorners = new Set([
    0, // top-left
    n - 1, // top-right
    (n - 1) * n, // bottom-left
    positions.length - 1, // bottom-right
  ]);

  let maxIter = 100;
  while (maxIter-- > 0) {
    const deg = getDegrees();

    let done = true;
    for (let i = 0; i < positions.length; i++) {
      const isBorder = borderPoints.has(i);
      const minDeg = 3;
      const maxDeg = isBorder ? 4 : 6; // border points cap at 4
      if (deg[i] < minDeg) done = false;
    }
    if (done) break;

    const candidates = [];
    for (let i = 0; i < positions.length; i++) {
      const isBorder_i = borderPoints.has(i);
      const maxDeg_i = isBorder_i ? 4 : 6;
      if (deg[i] >= maxDeg_i) continue;

      for (let j = i + 1; j < positions.length; j++) {
        const isBorder_j = borderPoints.has(j);
        const maxDeg_j = isBorder_j ? 4 : 6;
        if (deg[j] >= maxDeg_j) continue;

        const key = `${Math.min(i, j)},${Math.max(i, j)}`;
        if (!edges.has(key)) {
          candidates.push([dist(positions[i], positions[j]), i, j]);
        }
      }
    }

    if (!candidates.length) break;
    candidates.sort((a, b) => a[0] - b[0]);

    let added = false;
    for (const [d, i, j] of candidates) {
      // forbid connection between fixed corner points
      if (fixedCorners.has(i) && fixedCorners.has(j)) continue;
      // forbid connection between bottom-right corner and leftmost bottom-row point
      if (
        (i === bottomRightIdx && j === bottomLeftIdx) ||
        (i === bottomLeftIdx && j === bottomRightIdx)
      )
        continue;

      const isBorder_i = borderPoints.has(i);
      const maxDeg_i = isBorder_i ? 4 : 6;
      const isBorder_j = borderPoints.has(j);
      const maxDeg_j = isBorder_j ? 4 : 6;

      if (deg[i] >= maxDeg_i || deg[j] >= maxDeg_j) continue;
      if (!crossesAny(i, j, positions, edges)) {
        const key = `${Math.min(i, j)},${Math.max(i, j)}`;
        edges.add(key);
        added = true;
        break;
      }
    }

    if (!added) break;
  }
}

// global references for drag handlers
window.currentPositions = [];
window.currentEdges = null;

function generateNetwork() {
  const sliderValue = parseInt(document.getElementById("nodeCount").value);
  const numPoints = sliderValue * sliderValue;
  const positions = generateHexGrid(numPoints);
  window.currentPositions = positions;

  // For perfect square, grid is n×n
  const n = Math.sqrt(numPoints);
  const rows = n;
  const cols = n;

  const edges = buildHexEdges(positions, rows, cols);
  fillEdges(positions, edges);
  // store globals for drag/length enforcement
  window.currentEdges = edges;
  // adjacency map and original lengths
  const adj = {};
  const origLens = {};
  for (const edgeKey of edges) {
    const [a, b] = edgeKey.split(",").map(Number);
    if (!adj[a]) adj[a] = [];
    if (!adj[b]) adj[b] = [];
    adj[a].push(b);
    adj[b].push(a);
    const L = dist(positions[a], positions[b]);
    origLens[edgeKey] = L;
  }
  window.adjMap = adj;
  window.originalLengths = origLens;

  renderSVG(positions, edges);
  updateStats(positions, edges);
  document.getElementById("downloadBtn").disabled = false;
//   document.getElementById("stats").style.display = "grid";
}

function renderSVG(positions, edges) {
  const canvas = document.getElementById("canvas");
  canvas.innerHTML = "";

  const radius = parseFloat(document.getElementById("pointRadius").value);
  const strokeWidth = parseFloat(document.getElementById("strokeWidth").value);

  // Nodes group (draw first -> will be behind lines)
  const nodesGroup = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "g",
  );
  nodesGroup.setAttribute("id", "nodes");

  // compute fixed corner indices for this square grid
  const n = Math.round(Math.sqrt(positions.length));
  const fixedIndices = new Set([0, n - 1, (n - 1) * n, positions.length - 1]);

  for (let idx = 0; idx < positions.length; idx++) {
    const [x, y] = positions[idx];
    const circle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    circle.setAttribute("cx", x.toFixed(2));
    circle.setAttribute("cy", y.toFixed(2));
    circle.setAttribute("r", radius);
    circle.setAttribute("fill", "#ffff80");
    circle.dataset.i = idx;
    if (fixedIndices.has(idx)) circle.dataset.fixed = "1";
    nodesGroup.appendChild(circle);
  }

  canvas.appendChild(nodesGroup);

  // Edges group (draw after -> on top of nodes)
  const edgesGroup = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "g",
  );
  edgesGroup.setAttribute("id", "edges");

  for (const edgeKey of edges) {
    const [i, j] = edgeKey.split(",").map(Number);
    const [x1, y1] = positions[i];
    const [x2, y2] = positions[j];

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1.toFixed(2));
    line.setAttribute("y1", y1.toFixed(2));
    line.setAttribute("x2", x2.toFixed(2));
    line.setAttribute("y2", y2.toFixed(2));
    line.setAttribute("stroke", "#ff4db8");
    line.setAttribute("stroke-opacity", "0.3");
    line.setAttribute("stroke-width", strokeWidth);
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("fill", "none");
    // allow pointer events to reach circles behind lines
    line.style.pointerEvents = "none";
    line.dataset.a = i;
    line.dataset.b = j;

    edgesGroup.appendChild(line);
  }

  canvas.appendChild(edgesGroup);

  // Drag support: enable dragging of non-fixed circles
  let dragIndex = null;
  let dragOffset = [0, 0];
  let lastDragUpdateTime = 0;
  const dragThrottleMs = 33; // ~30fps during drag

  function updateLinesForIndex(idx) {
    const cx = parseFloat(window.currentPositions[idx][0]);
    const cy = parseFloat(window.currentPositions[idx][1]);
    const lines = canvas.querySelectorAll("line");
    lines.forEach((l) => {
      const a = parseInt(l.dataset.a, 10);
      const b = parseInt(l.dataset.b, 10);
      if (a === idx) {
        l.setAttribute("x1", cx.toFixed(2));
        l.setAttribute("y1", cy.toFixed(2));
      }
      if (b === idx) {
        l.setAttribute("x2", cx.toFixed(2));
        l.setAttribute("y2", cy.toFixed(2));
      }
    });
  }

  // Enforce max edge lengths (120% of original). Propagate moves to neighbors.
  function enforceMaxLengths(startIdx) {
    if (!window.originalLengths || !window.adjMap) return;
    const maxFactor = 1.2;
    const q = [startIdx];
    const visited = new Set();
    while (q.length) {
      const cur = q.shift();
      if (visited.has(cur)) continue;
      visited.add(cur);
      const neighs = window.adjMap[cur] || [];
      for (const nb of neighs) {
        const key = cur < nb ? `${cur},${nb}` : `${nb},${cur}`;
        const orig = window.originalLengths[key];
        if (!orig) continue;
        const maxL = orig * maxFactor;
        const pcur = window.currentPositions[cur];
        const pnb = window.currentPositions[nb];
        const dx = pnb[0] - pcur[0];
        const dy = pnb[1] - pcur[1];
        const L = Math.hypot(dx, dy);
        if (L > maxL + 0.0001) {
          const ux = dx / L;
          const uy = dy / L;
          // if neighbor is fixed, move current closer instead
          const nbCirc = canvas.querySelector(`circle[data-i="${nb}"]`);
          const curCirc = canvas.querySelector(`circle[data-i="${cur}"]`);
          const nbFixed = nbCirc && nbCirc.dataset.fixed === "1";
          const curFixed = curCirc && curCirc.dataset.fixed === "1";
          if (!nbFixed) {
            // move neighbor to allowed position
            const newX = pcur[0] + ux * maxL;
            const newY = pcur[1] + uy * maxL;
            window.currentPositions[nb][0] = newX;
            window.currentPositions[nb][1] = newY;
            // update circle and its lines
            const circ = canvas.querySelector(`circle[data-i="${nb}"]`);
            if (circ) {
              circ.setAttribute("cx", newX.toFixed(2));
              circ.setAttribute("cy", newY.toFixed(2));
            }
            updateLinesForIndex(nb);
            q.push(nb);
          } else if (!curFixed) {
            // move cur closer to nb
            const newCx = pnb[0] - ux * maxL;
            const newCy = pnb[1] - uy * maxL;
            window.currentPositions[cur][0] = newCx;
            window.currentPositions[cur][1] = newCy;
            const circ = canvas.querySelector(`circle[data-i="${cur}"]`);
            if (circ) {
              circ.setAttribute("cx", newCx.toFixed(2));
              circ.setAttribute("cy", newCy.toFixed(2));
            }
            updateLinesForIndex(cur);
            q.push(cur);
          }
        }
      }
    }
  }

  function onPointerMove(e) {
    if (dragIndex === null) return;
    const now = Date.now();
    if (now - lastDragUpdateTime < dragThrottleMs) return; // throttle updates
    lastDragUpdateTime = now;
    const p = e.touches ? e.touches[0] : e;
    const rect = canvas.getBoundingClientRect();
    let nx = p.clientX - rect.left - dragOffset[0];
    let ny = p.clientY - rect.top - dragOffset[1];
    nx = Math.max(MARGIN, Math.min(WIDTH - MARGIN, nx));
    ny = Math.max(MARGIN, Math.min(HEIGHT - MARGIN, ny));
    window.currentPositions[dragIndex][0] = nx;
    window.currentPositions[dragIndex][1] = ny;
    // update circle
    const circ = canvas.querySelector(`circle[data-i="${dragIndex}"]`);
    if (circ) {
      circ.setAttribute("cx", nx.toFixed(2));
      circ.setAttribute("cy", ny.toFixed(2));
    }
    updateLinesForIndex(dragIndex);
    // enforce edge max lengths and propagate adjustments
    enforceMaxLengths(dragIndex);
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (dragIndex !== null) {
      dragIndex = null;
    }
    document.removeEventListener("mousemove", onPointerMove);
    document.removeEventListener("mouseup", onPointerUp);
    document.removeEventListener("touchmove", onPointerMove);
    document.removeEventListener("touchend", onPointerUp);
  }

  function onPointerDown(e) {
    const target = e.target;
    if (target && target.tagName === "circle") {
      const idx = parseInt(target.dataset.i, 10);
      if (target.dataset.fixed === "1") return; // fixed corner
      dragIndex = idx;
      const rect = canvas.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      const cx = parseFloat(target.getAttribute("cx"));
      const cy = parseFloat(target.getAttribute("cy"));
      dragOffset[0] = p.clientX - rect.left - cx;
      dragOffset[1] = p.clientY - rect.top - cy;
      document.addEventListener("mousemove", onPointerMove);
      document.addEventListener("mouseup", onPointerUp);
      document.addEventListener("touchmove", onPointerMove, { passive: false });
      document.addEventListener("touchend", onPointerUp);
    }
  }

  // attach pointerdown to canvas to capture events even when circle behind lines
  canvas.addEventListener("mousedown", onPointerDown);
  canvas.addEventListener("touchstart", onPointerDown, { passive: false });
}

function updateStats(positions, edges) {
  const deg = {};
  for (let i = 0; i < positions.length; i++) deg[i] = 0;
  for (const edgeKey of edges) {
    const [a, b] = edgeKey.split(",").map(Number);
    deg[a]++;
    deg[b]++;
  }

  const degrees = Object.values(deg);
  const minDeg = Math.min(...degrees);
  const maxDeg = Math.max(...degrees);
  const avgDeg = (degrees.reduce((a, b) => a + b, 0) / degrees.length).toFixed(
    2,
  );

//   document.getElementById("statNodes").textContent = positions.length;
//   document.getElementById("statEdges").textContent = edges.size;
  // document.getElementById('statMinDeg').textContent = minDeg;
  // document.getElementById('statMaxDeg').textContent = maxDeg;
  // document.getElementById('statAvgDeg').textContent = avgDeg;
  // document.getElementById('statCrossings').textContent = '0 (planar)';
}

function downloadSVG() {
  const canvas = document.getElementById("canvas");
  const svg = canvas.parentElement.innerHTML;
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "linien-punkt-netz.svg";
  link.click();
  URL.revokeObjectURL(url);
}

// Generate initial network on page load
window.addEventListener("load", generateNetwork);
