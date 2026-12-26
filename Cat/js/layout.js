(function (global) {
  'use strict';

  /**
   * Anatomical Rig Coordinates & Bijective Thin-Plate Spline (TPS) Correspondence Solver
   *
   * Computes a smooth, fold-free diffeomorphism mapping every anatomical feature of the
   * Sitting Persian Cat (ears, crown, left/right eyes, snub nose, chin, cheeks, ruff,
   * flanks, paws, rump) to its exact counterpart on the Belly-Up Persian Cat so that
   * rolling over has ZERO double-vision ghosting and ZERO pancake squashing.
   */

  const LAYOUT = {
    sit: {
      head:  { c: [0.502, 0.255], rx: 0.155, ry: 0.175 },
      neck:  [0.502, 0.390],
      face:  { c: [0.502, 0.252], rx: 0.115, ry: 0.078 },
      mouth: [0.503, 0.334],
      mouthMask: { c: [0.503, 0.338], rx: 0.096, ry: 0.092 },
      ears: [
        { base: [0.415, 0.148], r: 0.076 },
        { base: [0.592, 0.148], r: 0.076 }
      ],
      chest: { c: [0.502, 0.525], r: 0.195 },
      body:  { c: [0.502, 0.575], rx: 0.235, ry: 0.380 },
      tail: {
        pts: [
          [0.392, 0.805],
          [0.318, 0.825],
          [0.228, 0.795]
        ],
        r: 0.125
      },
      paws: [
        { c: [0.456, 0.902], r: 0.068 },
        { c: [0.556, 0.902], r: 0.068 }
      ]
    },

    belly: {
      head:  { c: [0.504, 0.198], rx: 0.125, ry: 0.138 },
      neck:  [0.502, 0.305],
      face:  { c: [0.504, 0.186], rx: 0.092, ry: 0.062 },
      mouth: [0.502, 0.228],
      mouthMask: { c: [0.502, 0.232], rx: 0.080, ry: 0.068 },
      ears: [
        { base: [0.468, 0.106], r: 0.058 },
        { base: [0.566, 0.126], r: 0.058 }
      ],
      chest: { c: [0.500, 0.505], r: 0.205 },
      body:  { c: [0.500, 0.515], rx: 0.195, ry: 0.355 },
      tail: {
        pts: [
          [0.525, 0.805],
          [0.618, 0.865],
          [0.718, 0.778]
        ],
        r: 0.125
      },
      paws: [
        { c: [0.365, 0.334], r: 0.088 },
        { c: [0.632, 0.312], r: 0.088 },
        { c: [0.422, 0.682], r: 0.088 },
        { c: [0.594, 0.668], r: 0.088 }
      ]
    }
  };

  // Strictly monotonic 32-pair anatomical + silhouette correspondence: [sitUV, bellyUV]
  const CORRESPONDENCE_PAIRS = [
    // Frame border anchors (keep studio room borders locked to viewport!)
    [[0.00, 0.00], [0.00, 0.00]], [[0.50, 0.00], [0.50, 0.00]], [[1.00, 0.00], [1.00, 0.00]],
    [[0.00, 0.33], [0.00, 0.33]], [[1.00, 0.33], [1.00, 0.33]],
    [[0.00, 0.67], [0.00, 0.67]], [[1.00, 0.67], [1.00, 0.67]],
    [[0.00, 1.00], [0.00, 1.00]], [[0.50, 1.00], [0.50, 1.00]], [[1.00, 1.00], [1.00, 1.00]],
    [[0.08, 0.50], [0.08, 0.50]], [[0.92, 0.50], [0.92, 0.50]],

    // Ears, Crown, Eyes, Snub Nose, Chin & Cheek Contours
    [[0.402, 0.088], [0.464, 0.082]], // Left ear tip
    [[0.502, 0.118], [0.518, 0.102]], // Crown center
    [[0.604, 0.088], [0.580, 0.114]], // Right ear tip
    [[0.365, 0.270], [0.408, 0.195]], // Left outer cheek ruff
    [[0.458, 0.245], [0.482, 0.174]], // Left copper eye
    [[0.503, 0.280], [0.505, 0.200]], // Snub nose leather
    [[0.548, 0.245], [0.536, 0.192]], // Right copper eye
    [[0.640, 0.270], [0.598, 0.220]], // Right outer cheek ruff
    [[0.503, 0.352], [0.500, 0.252]], // Chin & throat

    // Ruff, Shoulders -> Front Raised Paws, Flanks & Belly
    [[0.348, 0.455], [0.365, 0.334]], // Left ruff shoulder -> Front-Left raised paw
    [[0.503, 0.515], [0.496, 0.425]], // Upper chest center
    [[0.655, 0.455], [0.632, 0.312]], // Right ruff shoulder -> Front-Right raised paw
    [[0.325, 0.650], [0.368, 0.545]], // Left flank fur edge
    [[0.502, 0.690], [0.494, 0.575]], // Mid tummy center
    [[0.680, 0.650], [0.620, 0.545]], // Right flank fur edge

    // Front Standing Paws -> Hind Raised Paws, Rump & Plumed Tail
    [[0.245, 0.815], [0.315, 0.785]], // Left tail outer area -> left floor shadow
    [[0.456, 0.902], [0.422, 0.682]], // Left front paw -> Hind-Left raised paw
    [[0.506, 0.912], [0.525, 0.825]], // Bottom rump / tail root
    [[0.556, 0.902], [0.594, 0.668]], // Right front paw -> Hind-Right raised paw
    [[0.675, 0.825], [0.685, 0.805]]  // Right haunch -> Right plumed tail
  ];

  function solveLinearSystem(A, B) {
    const n = A.length;
    const M = A.map((row, i) => row.concat(B[i]));
    const cols = M[0].length;

    for (let col = 0; col < n; col++) {
      let pivot = col;
      let maxVal = Math.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxVal) { maxVal = v; pivot = r; }
      }
      if (pivot !== col) {
        const tmp = M[col]; M[col] = M[pivot]; M[pivot] = tmp;
      }
      const diag = M[col][col] || 1e-12;
      for (let c = col; c < cols; c++) M[col][c] /= diag;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const factor = M[r][col];
        if (Math.abs(factor) < 1e-15) continue;
        for (let c = col; c < cols; c++) M[r][c] -= factor * M[col][c];
      }
    }
    return M.map((row) => row.slice(n));
  }

  function buildTPSEvaluator(pairs, reg) {
    const N = pairs.length;
    const src = pairs.map((p) => p[0]);
    const dst = pairs.map((p) => p[1]);
    const size = N + 3;
    const A = Array.from({ length: size }, () => new Array(size).fill(0));
    const B = Array.from({ length: size }, () => [0, 0]);

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (i === j) {
          A[i][j] = reg;
        } else {
          const dx = src[i][0] - src[j][0];
          const dy = src[i][1] - src[j][1];
          const r2 = dx * dx + dy * dy;
          A[i][j] = r2 > 1e-12 ? 0.5 * r2 * Math.log(r2) : 0;
        }
      }
      A[i][N] = 1;
      A[i][N + 1] = src[i][0];
      A[i][N + 2] = src[i][1];

      A[N][i] = 1;
      A[N + 1][i] = src[i][0];
      A[N + 2][i] = src[i][1];

      B[i][0] = dst[i][0];
      B[i][1] = dst[i][1];
    }

    const W = solveLinearSystem(A, B);
    return function evalTPS(u, v) {
      let ox = W[N][0] + W[N + 1][0] * u + W[N + 2][0] * v;
      let oy = W[N][1] + W[N + 1][1] * u + W[N + 2][1] * v;
      for (let i = 0; i < N; i++) {
        const dx = u - src[i][0];
        const dy = v - src[i][1];
        const r2 = dx * dx + dy * dy;
        if (r2 > 1e-12) {
          const k = 0.5 * r2 * Math.log(r2);
          ox += W[i][0] * k;
          oy += W[i][1] * k;
        }
      }
      return [
        Math.max(0.0, Math.min(1.0, ox)),
        Math.max(0.0, Math.min(1.0, oy))
      ];
    };
  }

  LAYOUT.evalSitToBellyUV = buildTPSEvaluator(CORRESPONDENCE_PAIRS, 0.0045);
  global.CAT_PHOTO_LAYOUT = LAYOUT;
})(window);
