export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface VoronoiShard {
  readonly id: number;
  readonly centroid: Vec2;
  readonly radius: number;
  readonly distFromOrigin: number;
  readonly area: number;
  readonly polygon: readonly Vec2[];
  readonly neighbors: readonly number[];
}

export interface FractureMeshData {
  readonly shards: readonly VoronoiShard[];
  readonly vertexCount: number;
  readonly positions: Float32Array;
  readonly uvs: Float32Array;
  readonly normals: Float32Array;
  readonly shardIds: Float32Array;
  readonly shardMeta: Float32Array; // cx, cy, distFromOrigin, edgeFlag (0 = face, 1 = bevel)
  readonly edgeProx: Float32Array; // 1.0 along polygon perimeter, 0.0 at centroid
}

interface ClipVertex {
  x: number;
  y: number;
  clipSite: number;
}

/** Sutherland-Hodgman clip of a convex CCW polygon against half-plane (P - M) · N <= 0. */
function clipPolygonHalfPlane(
  poly: readonly ClipVertex[],
  mx: number,
  my: number,
  nx: number,
  ny: number,
  siteIndex: number,
): ClipVertex[] {
  if (poly.length < 3) return [];
  const out: ClipVertex[] = [];
  const inside = (v: ClipVertex) => (v.x - mx) * nx + (v.y - my) * ny <= 1e-9;

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const aIn = inside(a);
    const bIn = inside(b);

    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const da = (a.x - mx) * nx + (a.y - my) * ny;
      const db = (b.x - mx) * nx + (b.y - my) * ny;
      const t = da / (da - db || 1);
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        clipSite: siteIndex,
      });
    } else if (!aIn && bIn) {
      const da = (a.x - mx) * nx + (a.y - my) * ny;
      const db = (b.x - mx) * nx + (b.y - my) * ny;
      const t = da / (da - db || 1);
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        clipSite: a.clipSite,
      });
      out.push(b);
    }
  }
  return out;
}

function generateSites(
  count: number,
  aspect: number,
  originX: number,
  originY: number,
  random: () => number,
): Vec2[] {
  const sites: Vec2[] = [];
  const minSpacing = Math.sqrt((aspect * 1.0) / Math.max(count, 1)) * 0.24;
  const minSpacingSq = minSpacing * minSpacing;
  const radialCount = Math.max(3, Math.floor(count * 0.32));
  const maxR = Math.hypot(Math.max(originX, aspect - originX), Math.max(originY, 1 - originY));

  const tryAdd = (x: number, y: number): boolean => {
    const cx = Math.min(aspect - 0.005, Math.max(0.005, x));
    const cy = Math.min(1 - 0.005, Math.max(0.005, y));
    for (const s of sites) {
      const dx = s.x - cx;
      const dy = s.y - cy;
      if (dx * dx + dy * dy < minSpacingSq) return false;
    }
    sites.push({ x: cx, y: cy });
    return true;
  };

  // Concentric impact-biased sites around origin
  let attempts = 0;
  while (sites.length < radialCount && attempts < radialCount * 12) {
    attempts++;
    const angle = random() * Math.PI * 2;
    const r = Math.pow(random(), 1.35) * maxR * 0.65 + 0.015;
    tryAdd(originX + Math.cos(angle) * r, originY + Math.sin(angle) * r);
  }

  // Stratified jittered sites across the rest of the viewport
  const remaining = Math.max(0, count - sites.length);
  const cols = Math.max(2, Math.ceil(Math.sqrt(remaining * aspect)));
  const rows = Math.max(2, Math.ceil(remaining / cols));
  const cellW = aspect / cols;
  const cellH = 1 / rows;
  for (let row = 0; row < rows && sites.length < count; row++) {
    for (let col = 0; col < cols && sites.length < count; col++) {
      tryAdd((col + 0.15 + random() * 0.7) * cellW, (row + 0.15 + random() * 0.7) * cellH);
    }
  }

  // Top up if spacing rejected a few
  attempts = 0;
  while (sites.length < count && attempts < count * 8) {
    attempts++;
    tryAdd(random() * aspect, random());
  }
  return sites;
}

export function buildVoronoiFracture(
  targetCount: number,
  aspect: number,
  originUv: readonly [number, number],
  shardDepth: number,
  random: () => number,
): FractureMeshData {
  const safeAspect = Math.max(0.25, aspect);
  const originX = originUv[0] * safeAspect;
  const originY = originUv[1];
  const sites = generateSites(
    Math.max(4, Math.min(220, targetCount)),
    safeAspect,
    originX,
    originY,
    random,
  );

  const shards: VoronoiShard[] = [];
  const rawNeighbors: number[][] = [];
  const siteToShard = new Int32Array(sites.length).fill(-1);
  const neighborSites = sites.map((sj, j) => ({ j, sj, distSq: 0 }));
  const others: typeof neighborSites = [];
  let totalTriangles = 0;

  for (let i = 0; i < sites.length; i++) {
    const si = sites[i]!;
    let poly: ClipVertex[] = [
      { x: 0, y: 0, clipSite: -1 },
      { x: safeAspect, y: 0, clipSite: -1 },
      { x: safeAspect, y: 1, clipSite: -1 },
      { x: 0, y: 1, clipSite: -1 },
    ];

    // Reuse O(N) scratch entries instead of allocating O(N²) neighbor objects.
    // Refill in site order before the stable sort to preserve tie-breaking.
    others.length = 0;
    for (const entry of neighborSites) {
      if (entry.j === i) continue;
      entry.distSq = (entry.sj.x - si.x) ** 2 + (entry.sj.y - si.y) ** 2;
      others.push(entry);
    }
    others.sort((a, b) => a.distSq - b.distSq);

    for (const { j, sj, distSq } of others) {
      let maxVertexDistSq = 0;
      for (const v of poly) {
        const d2 = (v.x - si.x) ** 2 + (v.y - si.y) ** 2;
        if (d2 > maxVertexDistSq) maxVertexDistSq = d2;
      }
      // Half-plane bisector cannot intersect polygon if site distance > 2 * max vertex distance
      if (distSq > 4 * maxVertexDistSq + 1e-6) break;

      const mx = (si.x + sj.x) * 0.5;
      const my = (si.y + sj.y) * 0.5;
      poly = clipPolygonHalfPlane(poly, mx, my, sj.x - si.x, sj.y - si.y, j);
      if (poly.length < 3) break;
    }

    if (poly.length < 3) continue;

    // Shoelace area and centroid
    let twiceArea = 0;
    let cx = 0;
    let cy = 0;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k]!;
      const b = poly[(k + 1) % poly.length]!;
      const cross = a.x * b.y - b.x * a.y;
      twiceArea += cross;
      cx += (a.x + b.x) * cross;
      cy += (a.y + b.y) * cross;
    }
    const area = Math.abs(twiceArea) * 0.5;
    if (area < 1e-7) continue;
    cx /= 3 * twiceArea;
    cy /= 3 * twiceArea;

    let maxR = 0;
    const neighborSet = new Set<number>();
    const cleanPoly: Vec2[] = [];
    for (const v of poly) {
      cleanPoly.push({ x: v.x, y: v.y });
      if (v.clipSite >= 0) neighborSet.add(v.clipSite);
      const r = Math.hypot(v.x - cx, v.y - cy);
      if (r > maxR) maxR = r;
    }

    const shardIndex = shards.length;
    siteToShard[i] = shardIndex;
    rawNeighbors.push([...neighborSet]);
    shards.push({
      id: shardIndex,
      centroid: { x: cx, y: cy },
      radius: maxR,
      distFromOrigin: Math.hypot(cx - originX, cy - originY),
      area,
      polygon: cleanPoly,
      neighbors: [],
    });
    // Front face fan (N triangles) + optional extruded bevel walls (2*N triangles)
    totalTriangles += cleanPoly.length + (shardDepth > 0 ? cleanPoly.length * 2 : 0);
  }

  // Remap neighbor site indices to finalized shard indices
  for (let sIdx = 0; sIdx < shards.length; sIdx++) {
    const mapped = rawNeighbors[sIdx]!.map((siteIdx) => siteToShard[siteIdx] ?? -1).filter(
      (id) => id >= 0 && id !== sIdx,
    );
    (shards[sIdx]! as { neighbors: readonly number[] }).neighbors = mapped;
  }
  const vertexCount = totalTriangles * 3;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const normals = new Float32Array(vertexCount * 3);
  const shardIds = new Float32Array(vertexCount);
  const shardMeta = new Float32Array(vertexCount * 4);
  const edgeProx = new Float32Array(vertexCount);

  let cursor = 0;
  const pushVertex = (
    lx: number,
    ly: number,
    lz: number,
    u: number,
    v: number,
    nx: number,
    ny: number,
    nz: number,
    shard: VoronoiShard,
    edgeFlag: number,
    prox: number,
  ) => {
    positions[cursor * 3] = lx;
    positions[cursor * 3 + 1] = ly;
    positions[cursor * 3 + 2] = lz;
    uvs[cursor * 2] = Math.min(1, Math.max(0, u));
    uvs[cursor * 2 + 1] = Math.min(1, Math.max(0, v));
    normals[cursor * 3] = nx;
    normals[cursor * 3 + 1] = ny;
    normals[cursor * 3 + 2] = nz;
    shardIds[cursor] = shard.id;
    shardMeta[cursor * 4] = shard.centroid.x;
    shardMeta[cursor * 4 + 1] = shard.centroid.y;
    shardMeta[cursor * 4 + 2] = shard.distFromOrigin;
    shardMeta[cursor * 4 + 3] = edgeFlag;
    edgeProx[cursor] = prox;
    cursor++;
  };

  for (const shard of shards) {
    const { cx, cy } = { cx: shard.centroid.x, cy: shard.centroid.y };
    const cu = cx / safeAspect;
    const cv = cy;
    const poly = shard.polygon;

    for (let k = 0; k < poly.length; k++) {
      const a = poly[k]!;
      const b = poly[(k + 1) % poly.length]!;
      // Front face triangle (CCW)
      pushVertex(0, 0, 0, cu, cv, 0, 0, 1, shard, 0, 0);
      pushVertex(a.x - cx, a.y - cy, 0, a.x / safeAspect, a.y, 0, 0, 1, shard, 0, 1);
      pushVertex(b.x - cx, b.y - cy, 0, b.x / safeAspect, b.y, 0, 0, 1, shard, 0, 1);

      // Extruded bevel side wall
      if (shardDepth > 0) {
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const len = Math.hypot(ex, ey) || 1;
        const enx = ey / len;
        const eny = -ex / len;
        const nLen = Math.hypot(enx, eny, 0.25);
        const nx = enx / nLen;
        const ny = eny / nLen;
        const nz = 0.25 / nLen;

        pushVertex(a.x - cx, a.y - cy, 0, a.x / safeAspect, a.y, nx, ny, nz, shard, 1, 1);
        pushVertex(a.x - cx, a.y - cy, -shardDepth, a.x / safeAspect, a.y, nx, ny, nz, shard, 1, 1);
        pushVertex(b.x - cx, b.y - cy, 0, b.x / safeAspect, b.y, nx, ny, nz, shard, 1, 1);

        pushVertex(b.x - cx, b.y - cy, 0, b.x / safeAspect, b.y, nx, ny, nz, shard, 1, 1);
        pushVertex(a.x - cx, a.y - cy, -shardDepth, a.x / safeAspect, a.y, nx, ny, nz, shard, 1, 1);
        pushVertex(b.x - cx, b.y - cy, -shardDepth, b.x / safeAspect, b.y, nx, ny, nz, shard, 1, 1);
      }
    }
  }

  return {
    shards,
    vertexCount: cursor,
    positions,
    uvs,
    normals,
    shardIds,
    shardMeta,
    edgeProx,
  };
}
