// Desenho do olho com cílios que mudam conforme a técnica e o formato escolhidos
export const TECHS = [
  { id: 'hibrida', match: /extens/i, name: 'Extensão de cílios', level: 3, n: 34, fan: 3, len: 1.04, w: 1.35 },
  { id: 'fio', match: /fio a fio/i, name: 'Fio a fio', level: 2, n: 30, fan: 1, len: 1, w: 1.9 },
  { id: 'brasileiro', match: /brasileiro/i, name: 'Volume brasileiro', level: 3, n: 34, fan: 2, len: 1.06, w: 1.6 },
  { id: 'russo', match: /russo/i, name: 'Volume russo', level: 5, n: 38, fan: 5, len: 1.12, w: 1.05 },
  { id: 'lifting', match: /lifting/i, name: 'Lash lifting', level: 1, n: 30, fan: 1, len: 0.74, w: 1.5, own: true }
];
export const SHAPES = [
  { id: 'natural', name: 'Natural', text: 'acompanha o desenho dos seus cílios', f: (t) => 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.06)) },
  { id: 'gatinho', name: 'Gatinho', text: 'fios mais longos no canto externo, que alongam o olhar', f: (t) => 0.42 + 0.78 * Math.pow(t, 1.35) },
  { id: 'boneca', name: 'Boneca', text: 'fios mais longos no centro, que abrem o olhar', f: (t) => 0.5 + 0.62 * Math.pow(Math.sin(Math.PI * t), 1.6) },
  { id: 'esquilo', name: 'Esquilo', text: 'ponto mais alto perto do fim da sobrancelha', f: (t) => 0.46 + 0.7 * Math.exp(-Math.pow((t - 0.72) / 0.24, 2)) }
];
const q = (a, b, c, t) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c;
const r1 = (n) => Math.round(n * 10) / 10;

export function eyeSvg(tech, shape) {
  const A = [92, 262], C = [262, 92], B = [448, 236]; let lashes = '';
  for (let i = 0; i < tech.n; i++) {
    const t = 0.04 + (i / (tech.n - 1)) * 0.95; const x = q(A[0], C[0], B[0], t), y = q(A[1], C[1], B[1], t);
    const jit = Math.sin(i * 12.9898) * 0.5; const L = 92 * tech.len * shape.f(t) * (1 + jit * 0.09);
    for (let k = 0; k < tech.fan; k++) {
      const spread = tech.fan > 1 ? (k / (tech.fan - 1) - 0.5) * (tech.fan > 2 ? 0.42 : 0.24) : 0;
      const a = (-128 + t * 96) * Math.PI / 180 + spread + jit * 0.05; const l = L * (1 - Math.abs(spread) * 0.35);
      const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; const bend = l * (tech.own ? 0.34 : 0.24);
      lashes += `<path d="M${r1(x)} ${r1(y)}Q${r1(x + Math.cos(a) * l * 0.5 + Math.sin(a) * bend * (t < 0.35 ? -0.5 : -0.9))} ${r1(y + Math.sin(a) * l * 0.5 + bend * 0.75)} ${r1(ex)} ${r1(ey)}" style="--i:${i}"/>`;
    }
  }
  let low = ''; for (let i = 0; i < 17; i++) { const t = 0.2 + i / 16 * 0.74; const x = q(A[0], 280, B[0], t), y = q(A[1], 352, B[1], t); low += `<path d="M${r1(x)} ${r1(y)}q${r1((t - 0.42) * 9)} 7 ${r1((t - 0.4) * 24)} ${r1(13 + Math.sin(i * 7) * 2)}"/>`; }
  let iris = ''; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; iris += `<path d="M${r1(270 + Math.cos(a) * 26)} ${r1(226 + Math.sin(a) * 26)}L${r1(270 + Math.cos(a) * 52)} ${r1(226 + Math.sin(a) * 52)}"/>`; }
  return `<svg viewBox="24 6 540 360" role="img" aria-label="Ilustração: ${tech.name}, formato ${shape.name.toLowerCase()}">
    <defs><clipPath id="eyeClip"><path d="M92 262Q262 92 448 236Q280 352 92 262Z"/></clipPath></defs>
    <path class="crease" d="M84 212Q250 44 462 190"/>
    <g clip-path="url(#eyeClip)"><rect class="sclera" x="60" y="60" width="420" height="300"/><circle class="iris" cx="270" cy="226" r="60"/><g class="iris-l">${iris}</g><circle class="pupil" cx="270" cy="226" r="25"/><circle class="glint" cx="290" cy="203" r="9"/><path class="lidshade" d="M92 262Q262 92 448 236L448 262Q262 122 92 288Z"/></g>
    <path class="lower" d="M92 262Q280 352 448 236"/><g class="low">${low}</g>
    <path class="lid" d="M92 262Q262 92 448 236"/><g class="lashes" stroke-width="${tech.w}">${lashes}</g></svg>`;
}
