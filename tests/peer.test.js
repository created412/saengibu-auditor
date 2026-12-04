// 학급 카드를 눌러 연 세특은 학급 카드와 같은 점수여야 한다 — 학급 감사는 반 전체와 견줘(고유성 · 중복안전성) 점수를 매긴다
// 실행: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

['korean', 'lexicon', 'engine', 'demo'].forEach((f) => require(path.join(__dirname, '..', 'js', `${f}.js`)));
const { engine: E, demo } = globalThis.SA;
const students = demo.classDemo.students;

test('학급 카드를 눌러 열면 카드와 같은 점수가 나온다 — 예시 학급 30명 모두', () => {
  const c = E.classAudit(students);
  for (const r of c.results) {
    const st = students.find((s) => s.id === r.id);
    const a = E.auditInClass(st.text, { sources: st.source }, E.classPeers(students, st.id));
    assert.equal(a.overall, r.audit.overall, `${st.id} ${st.name}`);
    assert.deepEqual(a.scores, r.audit.scores, `${st.id} ${st.name}`);
  }
});

test('반과 견주지 않으면 같은 틀의 세특이 더 높게 나온다 — 고친 문제가 무엇이었는지', () => {
  const st = students.find((s) => s.id === '20301');
  const alone = E.audit(st.text, { sources: st.source });
  const inClass = E.auditInClass(st.text, { sources: st.source }, E.classPeers(students, st.id));
  assert.ok(alone.overall > inClass.overall, `${alone.overall} > ${inClass.overall}`);
  assert.ok(inClass.scores.dup < 100, '반에 같은 문장 뼈대가 11명 — 중복안전성이 깎인다');
});

test('연 뒤에 글을 고치면 고친 글로 반과 다시 견준다', () => {
  const st = students.find((s) => s.id === '20301');
  const peers = E.classPeers(students, st.id);
  // 20302 는 짧은 글(뼈대 2마디)이라 중복 문턱 아래, 20303 은 같은 뼈대라 중복 — 두 갈래 모두 반과 다시 견준다
  for (const donor of ['20302', '20303']) {
    const edited = students.find((s) => s.id === donor).text;
    const a = E.auditInClass(edited, { sources: st.source }, peers);
    const c = E.classAudit(students.map((s) => (s.id === st.id ? { ...s, text: edited } : s)));
    const r = c.results.find((x) => x.id === st.id);
    assert.equal(a.overall, r.audit.overall, donor);
    assert.deepEqual(a.scores, r.audit.scores, donor);
    if (donor === '20303') assert.ok(a.scores.dup < 100, '다른 학생 글을 옮겨 오면 중복안전성이 깎인다');
  }
});

test('학번이 겹쳐도(같은 줄 두 번 · 한 학생 두 과목) 줄마다 카드와 같은 점수가 나온다', () => {
  const same = students.map((s, i) => (i === 5 ? { ...students[4] } : s));              // 같은 줄을 두 번 붙여 넣음
  const shared = students.map((s, i) => (i === 1 ? { ...s, id: students[0].id } : s));  // 다른 글, 같은 학번
  for (const cls of [same, shared]) {
    const c = E.classAudit(cls);
    cls.forEach((row, i) => {
      const a = E.auditInClass(row.text, { sources: row.source }, E.classPeers(cls, row));
      assert.equal(a.overall, c.results[i].audit.overall, `${i} ${row.id}`);
      assert.deepEqual(a.scores, c.results[i].audit.scores, `${i} ${row.id}`);
    });
  }
  // 같은 글이 두 줄이면 서로 중복이다 — 카드도, 열었을 때도
  const c = E.classAudit(same);
  assert.ok(c.results[4].audit.scores.dup < 100 && c.results[5].audit.scores.dup < 100);
});

test('학번이 겹쳐도 판단은 그 줄 것을 쓰고, 결과에 줄 번호가 있다(카드 → 그 줄을 연다)', () => {
  const cls = students.map((s, i) => (i === 1 ? { ...s, id: students[0].id } : { ...s })).map((s) => ({ ...s, verified: new Set() }));
  const issue = E.audit(cls[0].text, { sources: cls[0].source }).issues.find((i) => i.grade === 'caution' && i.penalty > 0);
  cls[0].verified.add(issue.signature);                                   // 첫 줄에만 '확인함'
  const c = E.classAudit(cls, { verifiedFor: (id, row) => row.verified });
  c.results.forEach((r, i) => assert.equal(r.idx, i));
  const a0 = E.auditInClass(cls[0].text, { sources: cls[0].source, verified: cls[0].verified }, E.classPeers(cls, cls[0]));
  const a1 = E.auditInClass(cls[1].text, { sources: cls[1].source, verified: cls[1].verified }, E.classPeers(cls, cls[1]));
  assert.equal(c.results[0].audit.overall, a0.overall);
  assert.equal(c.results[1].audit.overall, a1.overall);
  assert.ok(!c.results[0].audit.issues.some((i) => i.signature === issue.signature));
});

test('교사가 확인한 문제는 학급 카드에서도 감점이 없어진다 — 열었을 때와 같게', () => {
  const st = students.find((s) => s.id === '20301');
  const issue = E.audit(st.text, { sources: st.source }).issues.find((i) => i.grade === 'caution' && i.penalty > 0);
  assert.ok(issue, '감점이 있는 주의 문제');
  const verified = new Set([issue.signature]);
  const before = E.classAudit(students).results.find((r) => r.id === st.id).audit.overall;
  const c = E.classAudit(students, { verifiedFor: (id) => (id === st.id ? verified : new Set()) });
  const r = c.results.find((x) => x.id === st.id);
  const a = E.auditInClass(st.text, { sources: st.source, verified }, E.classPeers(students, st.id));
  assert.equal(a.overall, r.audit.overall);
  assert.ok(r.audit.overall > before, `${r.audit.overall} > ${before}`);
  assert.ok(!r.audit.issues.some((i) => i.signature === issue.signature));
});
