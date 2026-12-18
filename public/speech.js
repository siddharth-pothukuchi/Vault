/* Spoken math → MathML.
   Some older College Board items ship their math as small PNG images, with the expression spelled out in the
   alt text ("r to the fifth power, plus 13 r cubed, plus 19"). Those images are a different font and size from
   the text and sit off the baseline. This rebuilds real MathML from the alt text so MathJax can set it like
   everything else. Anything it does not fully understand returns null, and the caller keeps the image. */

const WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const ORDINAL = { second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const DENOM = {
  half: 2, halves: 2, third: 3, thirds: 3, fourth: 4, fourths: 4, quarter: 4, quarters: 4, fifth: 5, fifths: 5,
  sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10,
};
const REL = { EQ: '=', LT: '&lt;', GT: '&gt;', LE: '≤', GE: '≥', NE: '≠' };

// longest phrases first so "is less than or equal to" wins over "is less than"
const PHRASES = [
  [/\bis less than or equal to\b/g, ' LE '],
  [/\bis greater than or equal to\b/g, ' GE '],
  [/\bis not equal to\b/g, ' NE '],
  [/\bis less than\b/g, ' LT '],
  [/\bis greater than\b/g, ' GT '],
  [/\b(?:which |that )?(?:is equal to|equals)\b/g, ' EQ '],
  [/\bopen parenthesis\b/g, ' LP '],
  [/\bclose parenthesis\b/g, ' RP '],
  [/\bthe fraction with numerator\b/g, ' FN '],
  [/\band denominator\b/g, ' FD '],
  [/\bend fraction\b/g, ' FE '],
  [/\bthe fraction\b/g, ' '],
  [/\b(?:the )?square root of\b/g, ' SQRT '],
  [/\bend root\b/g, ' RE '],
  [/\bto the (\w+)(?: power)?\b/g, ' POW_$1 '],
  [/\bsquared\b/g, ' POW_2 '],
  [/\bcubed\b/g, ' POW_3 '],
  [/\bdivided by\b/g, ' DIV '],
  [/\btimes\b/g, ' TIMES '],
  [/\bplus\b/g, ' PLUS '],
  [/\bminus\b/g, ' MINUS '],
  [/\bnegative\b/g, ' NEG '],
  [/\bover\b/g, ' OVER '],
  [/\bdegrees?\b/g, ' DEG '],
  [/\bpercent\b/g, ' PCT '],
  [/\bpoint\b/g, ' POINT '],
  [/\bof\b/g, ' OF '],
];

function tokenize(alt) {
  let s = ` ${alt.replace(/&[a-z]+;/gi, ' ').replace(/[.;:]\s*$/, '')} `;
  // "three halves" → 3 over 2
  s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)[ -](halfs?|halves|thirds?|fourths?|quarters?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?)\b/gi,
    (_, n, d) => ` ${WORD_NUM[n.toLowerCase()]} OVER ${DENOM[d.toLowerCase()] ?? DENOM[d.toLowerCase().replace(/s$/, '')]} `);
  // keywords are matched case-insensitively; single letters keep their case (I, V, R are different variables)
  s = s.replace(/\b[A-Za-z]{2,}\b/g, (w) => w.toLowerCase());
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  const toks = s.match(/\d{1,3}(?:,\d{3})+(?!\d)|\d+|POW_\w+|[A-Za-z]+|,/g) || [];
  return toks.filter((t) => t !== ',');
}

const KEYWORDS = new Set(['LE', 'GE', 'NE', 'LT', 'GT', 'EQ', 'LP', 'RP', 'FN', 'FD', 'FE', 'SQRT', 'RE', 'DIV', 'TIMES', 'PLUS', 'MINUS', 'NEG', 'OVER', 'DEG', 'PCT', 'POINT', 'OF']);

export function speechToMathML(alt) {
  if (!alt || alt.length > 200) return null;
  const toks = tokenize(alt);
  if (!toks.length) return null;
  for (const t of toks) {
    if (KEYWORDS.has(t) || /^POW_/.test(t) || /^\d[\d,]*$/.test(t) || /^[A-Za-z]$/.test(t)) continue;
    return null; // a real word (a sentence, a figure description): leave the image alone
  }
  let i = 0;
  const peek = () => toks[i];
  const take = (t) => { if (toks[i] !== t) throw 0; i++; };
  const isNum = (t) => /^\d[\d,]*$/.test(t || '');
  const isVar = (t) => /^[A-Za-z]$/.test(t || '');
  const startsPrimary = (t) => isNum(t) || isVar(t) || t === 'LP' || t === 'SQRT' || t === 'FN';

  function rel(stop) {
    let out = sum();
    while (REL[peek()] && peek() !== stop) { const op = REL[toks[i++]]; out += `<mo>${op}</mo>${sum()}`; }
    return out;
  }
  function sum() {
    let out = term();
    while (peek() === 'PLUS' || peek() === 'MINUS') { const op = toks[i++] === 'PLUS' ? '+' : '−'; out += `<mo>${op}</mo>${term()}`; }
    return out;
  }
  function term() {
    let out = product();
    for (;;) {
      if (peek() === 'OVER') { i++; out = `<mfrac><mrow>${out}</mrow><mrow>${product()}</mrow></mfrac>`; }
      else if (peek() === 'TIMES') { i++; out += `<mo>×</mo>${product()}`; }
      else if (peek() === 'DIV') { i++; out += `<mo>÷</mo>${product()}`; }
      else return out;
    }
  }
  function product() {
    let out = '';
    if (peek() === 'NEG') { i++; out += '<mo>−</mo>'; }
    if (!startsPrimary(peek())) throw 0;
    while (startsPrimary(peek())) out += postfix(primary());
    return `<mrow>${out}</mrow>`;
  }
  function number() {
    let n = toks[i++];
    if (peek() === 'POINT') {
      i++;
      let d = '';
      while (/^\d+$/.test(peek() || '') && (d === '' || peek().length === 1)) d += toks[i++];
      if (!d) throw 0;
      n += `.${d}`;
    }
    return `<mn>${n}</mn>`;
  }
  function primary() {
    const t = peek();
    if (isNum(t)) return number();
    if (isVar(t)) {
      i++;
      if (peek() === 'OF') {
        i++;
        const arg = peek() === 'LP' ? (i++, (() => { const a = rel('RP'); take('RP'); return a; })()) : product();
        return `<mi>${t}</mi><mo>(</mo>${arg}<mo>)</mo>`;
      }
      return `<mi>${t}</mi>`;
    }
    if (t === 'LP') { i++; const a = rel('RP'); take('RP'); return `<mrow><mo>(</mo>${a}<mo>)</mo></mrow>`; }
    if (t === 'SQRT') {
      i++;
      const a = toks.includes('RE', i) ? (() => { const r = rel(); take('RE'); return r; })() : product();
      return `<msqrt>${a}</msqrt>`;
    }
    if (t === 'FN') {
      i++;
      const num = sum(); take('FD');
      const den = sum();
      if (peek() === 'FE') i++;
      return `<mfrac><mrow>${num}</mrow><mrow>${den}</mrow></mfrac>`;
    }
    throw 0;
  }
  function postfix(base) {
    for (;;) {
      const t = peek() || '';
      if (t.startsWith('POW_')) {
        i++;
        const e = t.slice(4);
        const k = ORDINAL[e] ?? (/^\d+$/.test(e) ? e : /^[a-z]$/i.test(e) ? null : undefined);
        if (k === undefined) throw 0;
        base = `<msup><mrow>${base}</mrow>${k === null ? `<mi>${e}</mi>` : `<mn>${k}</mn>`}</msup>`;
      } else if (t === 'DEG') { i++; base += '<mo>°</mo>'; }
      else if (t === 'PCT') { i++; base += '<mo>%</mo>'; }
      else return base;
    }
  }

  try {
    const out = rel();
    if (i !== toks.length) return null;
    return `<math><mrow>${out}</mrow></math>`;
  } catch {
    return null;
  }
}
