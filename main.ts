const fs = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const b = fs.readFileSync(inDir + '/' + name);
const n = b.length;

// Open-addressing hash table over word bytes in the input buffer.
// Slots store start+1 (0 = empty), length and count; no per-token strings.
// Identity is always confirmed by comparing the full word bytes, so hash
// collisions between different words can never merge their counts.
let cap = 16384;
while (cap < n / 8 && cap < 131072) cap *= 2;
let mask = cap - 1;
let starts = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let used = new Int32Array(cap);
let usedN = 0;

let st = -1;
let h = 0;
for (let i = 0; i <= n; i++) {
  const c = i < n ? b[i] : 32;
  if (((c - 97) >>> 0) < 26) {
    if (st < 0) { st = i; h = 0; }
    h = Math.imul(h ^ c, 2654435761);
  } else if (st >= 0) {
    const len = i - st;
    let hh = h ^ len;
    hh ^= hh >>> 16;
    if (usedN * 10 > cap * 8) {
      // Grow: rehash every distinct word from its bytes in the buffer.
      cap *= 2;
      mask = cap - 1;
      const os = starts, ol = lens, oc = counts, ou = used;
      starts = new Int32Array(cap);
      lens = new Int32Array(cap);
      counts = new Int32Array(cap);
      used = new Int32Array(cap);
      for (let u = 0; u < usedN; u++) {
        const j = ou[u];
        const s0 = os[j] - 1, l0 = ol[j];
        let hj = 0;
        for (let k = 0; k < l0; k++) hj = Math.imul(hj ^ b[s0 + k], 2654435761);
        hj ^= l0;
        hj ^= hj >>> 16;
        let idx = hj & mask;
        while (starts[idx] !== 0) idx = (idx + 1) & mask;
        starts[idx] = os[j];
        lens[idx] = l0;
        counts[idx] = oc[j];
        used[u] = idx;
      }
    }
    let idx = hh & mask;
    for (;;) {
      const os = starts[idx];
      if (os === 0) {
        starts[idx] = st + 1;
        lens[idx] = len;
        counts[idx] = 1;
        used[usedN++] = idx;
        break;
      }
      if (lens[idx] === len) {
        const o = os - 1;
        let eq = true;
        for (let k = 0; k < len; k++) {
          if (b[o + k] !== b[st + k]) { eq = false; break; }
        }
        if (eq) { counts[idx]++; break; }
      }
      idx = (idx + 1) & mask;
    }
    st = -1;
  }
}

// Partial selection of the best ten: count descending, then word ascending
// byte by byte (a word that begins another comes first). Words are compared
// in the buffer; only the winning ten are turned into strings.
const bestS = new Int32Array(10);
const bestL = new Int32Array(10);
const bestC = new Int32Array(10);
let bn = 0;
for (let u = 0; u < usedN; u++) {
  const j = used[u];
  const s = starts[j] - 1, l = lens[j], c = counts[j];
  if (bn === 10) {
    const tc = bestC[9];
    if (c < tc) continue;
    if (c === tc) {
      const ts = bestS[9], tl = bestL[9], m = l < tl ? l : tl;
      let d = 0;
      for (let i = 0; i < m; i++) { d = b[s + i] - b[ts + i]; if (d) break; }
      if (d === 0) d = l - tl;
      if (d > 0) continue;
    }
  }
  let i = bn < 10 ? bn : 9;
  while (i > 0) {
    const pc = bestC[i - 1];
    let before;
    if (c !== pc) {
      before = c > pc;
    } else {
      const ps = bestS[i - 1], pl = bestL[i - 1], m = l < pl ? l : pl;
      let d = 0;
      for (let k = 0; k < m; k++) { d = b[s + k] - b[ps + k]; if (d) break; }
      if (d === 0) d = l - pl;
      before = d < 0;
    }
    if (!before) break;
    if (i < 10) { bestS[i] = bestS[i - 1]; bestL[i] = bestL[i - 1]; bestC[i] = bestC[i - 1]; }
    i--;
  }
  bestS[i] = s;
  bestL[i] = l;
  bestC[i] = c;
  if (bn < 10) bn++;
}

let out = '';
for (let i = 0; i < bn; i++) {
  out += b.toString('latin1', bestS[i], bestS[i] + bestL[i]) + ' ' + bestC[i] + '\n';
}
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
fs.writeFileSync(outDir + '/' + outName, out);
