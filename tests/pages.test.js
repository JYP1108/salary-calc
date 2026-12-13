/*!
 * 생활 계산소(실수령액) - 사례 표·내부 링크 검증 (Node 전용, 의존성 없음)
 * 실행: node tests/pages.test.js
 *
 * ① 사례 비교표 검증
 *   index.html의 data-cases="net-pay" 표에 적힌 금액이 계산 엔진(assets/calc.js) 결과와 같은지 확인한다.
 *   본문에 적어 둔 차이 금액(비과세, 부양가족)도 함께 확인한다.
 * ② 내부 링크 검증
 *   이 저장소 안의 페이지(about.html 등)로 가는 링크가 실제 파일을 가리키는지 확인하고,
 *   루트 저장소(JYP1108.github.io)에 있는 경로는 정해진 목록에 있는지만 확인한다.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Calc = require(path.join(__dirname, '..', 'assets', 'calc.js'));

const ROOT = path.join(__dirname, '..');

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed++;
    failures.push({ name, message: err.message });
    console.log('  ✗ ' + name + ' — ' + err.message);
  }
}

function group(title) {
  console.log('\n' + title);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function won(n) {
  return Math.round(n).toLocaleString('ko-KR') + '원';
}

function rows() {
  const html = read('index.html');
  const table = /<table[^>]*data-cases="net-pay"[^>]*>([\s\S]*?)<\/table>/.exec(html);
  assert.ok(table, 'index.html에 net-pay 사례 표가 없습니다');
  const out = [];
  const re = /<tr data-case='([^']+)'>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(table[1])) !== null) {
    const cells = {};
    const cellRe = /data-out="([^"]+)"[^>]*>([^<]*)</g;
    let c;
    while ((c = cellRe.exec(m[2])) !== null) cells[c[1]] = c[2].trim();
    out.push({ input: JSON.parse(m[1]), cells });
  }
  return out;
}

group('① 실수령액 사례 표');
test('사례 표가 4개 이상이다', function () {
  assert.ok(rows().length >= 4, '사례 행이 ' + rows().length + '개뿐입니다');
});

test('조건별 금액이 엔진과 같다', function () {
  rows().forEach(function (row, i) {
    const r = Calc.netPay(Object.assign({ rates: Calc.RATES_2026 }, row.input));
    const expected = {
      monthlyTaxable: won(r.monthlyTaxable),
      insuranceTotal: won(r.insurance.total),
      taxTotal: won(r.incomeTax + r.localTax),
      netMonthly: won(r.netMonthly)
    };
    Object.keys(expected).forEach(function (key) {
      assert.strictEqual(row.cells[key], expected[key], (i + 1) + '행 ' + key + ': 표=' + row.cells[key] + ' 계산=' + expected[key]);
    });
  });
});

test('본문에 적은 비과세·부양가족 차이가 계산과 같다', function () {
  const list = rows();
  const net = list.map(function (row) {
    return Calc.netPay(Object.assign({ rates: Calc.RATES_2026 }, row.input)).netMonthly;
  });
  const html = read('index.html');
  const claims = [
    { diff: net[1] - net[0], text: won(net[1] - net[0]) }, // 비과세 20만원
    { diff: net[2] - net[1], text: won(net[2] - net[1]) }, // 배우자·자녀 1명
    { diff: net[3] - net[1], text: won(net[3] - net[1]) } // 배우자·자녀 2명
  ];
  claims.forEach(function (claim) {
    assert.ok(claim.diff > 0, '차이가 0 이하입니다: ' + claim.diff);
    assert.ok(html.indexOf(claim.text) !== -1, '본문에 ' + claim.text + '가 없습니다');
  });
  assert.strictEqual(net[1] - net[0], 48800, '비과세 차이가 48,800원이 아닙니다: ' + (net[1] - net[0]));
});

group('② 내부 링크');
const ROOT_SITE = new Set([
  '/',
  '/about.html',
  '/privacy.html',
  '/contact.html',
  '/salary-calc/',
  '/calc/tax-refund/',
  '/calc/car-tax/',
  '/calc/unemployment/',
  '/calc/weekly-holiday/',
  '/calc/loan/',
  '/guides/',
  '/guides/year-end-tax-refund.html',
  '/guides/net-pay-2026.html',
  '/guides/car-tax-2026.html',
  '/guides/unemployment-benefit.html',
  '/guides/weekly-holiday-pay.html',
  '/guides/loan-repayment.html'
]);

test('링크가 실제 파일이나 루트 사이트의 정해진 경로를 가리킨다', function () {
  const files = fs.readdirSync(ROOT).filter(function (n) { return n.endsWith('.html'); });
  assert.ok(files.length >= 2, 'HTML 파일이 2개 미만입니다');
  const broken = [];
  files.forEach(function (name) {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
    const re = /(href|src)="([^"]+)"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const href = m[2];
      if (/^(https?:|mailto:|tel:|data:|#)/.test(href)) continue;
      const clean = href.split('#')[0].split('?')[0];
      if (!clean) continue;
      if (clean.startsWith('/')) {
        if (!ROOT_SITE.has(clean)) broken.push(name + ' → ' + href + ' (루트 사이트에 없는 경로)');
        continue;
      }
      let target = path.join(ROOT, clean);
      if (!fs.existsSync(target)) {
        if (!path.extname(target) && fs.existsSync(path.join(target, 'index.html'))) continue;
        broken.push(name + ' → ' + href);
      }
    }
  });
  assert.deepStrictEqual(broken, []);
});

test('sitemap의 URL이 실제 파일을 가리킨다', function () {
  const xml = read('sitemap.xml');
  const re = /<loc>https:\/\/jyp1108\.github\.io\/salary-calc(\/[^<]*)<\/loc>/g;
  const missing = [];
  let count = 0;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const rel = m[1] === '/' ? 'index.html' : m[1].replace(/^\//, '');
    const target = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
    if (!fs.existsSync(target)) missing.push(m[1]);
    count++;
  }
  assert.ok(count >= 2, 'sitemap URL이 2개 미만입니다');
  assert.deepStrictEqual(missing, []);
});

/* ------------------------------------------------------------------ */
console.log('\n결과: ' + passed + ' 통과, ' + failed + ' 실패');
if (failed > 0) {
  failures.forEach(function (f) {
    console.log('  - ' + f.name + ': ' + f.message);
  });
  process.exit(1);
}
