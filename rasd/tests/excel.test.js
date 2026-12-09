'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { readTeachersFile, writeTemplate, writeReport } = require('../electron/lib/excel');

test('template round trip and report export', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rasdx-'));
  const f = path.join(dir, 't.xlsx');
  await writeTemplate(f, 'ar');
  const rows = await readTeachersFile(f);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].personal_no, '850101234');
  assert.equal(rows[0].subject, 'اللغة العربية');
  const csv = path.join(dir, 'a.csv');
  fs.writeFileSync(csv, 'Name,Personal Number\nسارة,12345\n');
  const r2 = await readTeachersFile(csv);
  assert.deepEqual([r2[0].name, r2[0].personal_no], ['سارة', '12345']);
  const out = path.join(dir, 'r.xlsx');
  await writeReport(out, { title: 'تقرير', header: fs.readFileSync(path.join(__dirname, '../electron/assets/letterhead.jpg')), principal: { name: 'هيفاء', title: 'مديرة المدرسة' }, columns: [{ label: 'الاسم' }, { label: 'الساعات', type: 'number' }], rows: [['أ', 3]] });
  assert.ok(fs.statSync(out).size > 1000);
});
