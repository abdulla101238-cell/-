'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { Store } = require('../electron/lib/db');
const { Rasd } = require('../electron/lib/services');

let clockNow = new Date(2026, 11, 6, 7, 5, 0); // Sunday 6 Dec 2026 07:05
const setTime = (d, h, m) => { clockNow = new Date(2026, 11, d, h, m, 0); };

async function setup(file = null, key = null) {
  const store = await Store.open({ file, key });
  const app = new Rasd(store, { clock: () => clockNow });
  const admin = app.createAdmin({ username: 'admin', full_name: 'المسؤول', password: 'secret123' });
  const cycle = app.createCycle({ name: 'دورة 1', start_date: '2026-12-06', end_date: '2026-12-17', work_days: [0, 1, 2, 3, 4],
    start_time: '07:00', end_time: '14:00', late_grace: 10, early_grace: 10, make_current: true }, admin);
  return { app, admin, cycle, store };
}

test('check-in / check-out flow with multiple sessions and hour calculation', async () => {
  setTime(6, 7, 5);
  const { app, admin } = await setup();
  app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد', subject: 'رياضيات' }, admin);
  app.createTeacher({ personal_no: '٨٥٠١٠١٢٣٥', name: 'مريم علي', subject: 'علوم' }, admin);

  assert.throws(() => app.checkIn('12'), /INVALID_ID/);
  assert.throws(() => app.checkIn('999999999'), /ID_NOT_FOUND/);
  assert.throws(() => app.checkOut('850101234'), /NOT_CHECKED_IN/);

  const r1 = app.checkIn('850101234');
  assert.equal(r1.name, 'فاطمة أحمد');
  assert.equal(r1.lateMinutes, 0);
  assert.throws(() => app.checkIn('850101234'), /ALREADY_CHECKED_IN/);
  assert.throws(() => app.checkOut('850101234'), /TOO_SOON/);

  setTime(6, 10, 5);
  const o1 = app.checkOut('850101234');
  assert.equal(o1.sessionMinutes, 180);
  setTime(6, 10, 35);
  app.checkIn('850101234');
  setTime(6, 13, 0);
  const o2 = app.checkOut('850101234');
  assert.equal(o2.sessionMinutes, 145);
  assert.equal(o2.dayMinutes, 325);

  // second teacher arrives late (Arabic digits normalised) and forgets to check out
  setTime(6, 7, 45);
  const r2 = app.checkIn('850101235');
  assert.equal(r2.lateMinutes, 45);

  setTime(6, 13, 30);
  const dash = app.dashboard({});
  assert.equal(dash.kpi.totalTeachers, 2);
  assert.equal(dash.kpi.presentToday, 2);
  assert.equal(dash.kpi.inNow, 1);
  assert.equal(dash.kpi.lateToday, 1);
  assert.equal(dash.kpi.todayMinutes, 325);

  // next day: forgotten record becomes incomplete and is not counted
  setTime(7, 8, 0);
  const tot = app.teacherTotals({});
  const maryam = tot.totals.find((t) => t.name === 'مريم علي');
  assert.equal(maryam.worked, 0);
  assert.equal(maryam.incomplete, 1);
  const fatima = tot.totals.find((t) => t.name === 'فاطمة أحمد');
  assert.equal(fatima.worked, 325);
  assert.equal(fatima.present_days, 1);
  assert.equal(fatima.absent_days, 0); // absences are never assumed – only entered by hand
  assert.equal(fatima.early, 60);

  // admin fixes the incomplete record -> counted afterwards and audited
  const rec = app.listAttendance({ status: 'incomplete' })[0];
  assert.throws(() => app.updateRecord(rec.id, { check_out: '14:00' }, '', admin), /REASON_REQUIRED/);
  app.updateRecord(rec.id, { check_out: '14:00' }, 'نسيت تسجيل الانصراف', admin);
  const tot2 = app.teacherTotals({});
  assert.equal(tot2.totals.find((t) => t.name === 'مريم علي').worked, 375);
  const audit = app.listAudit({ action: 'attendance.update' });
  assert.equal(audit.length, 1);
  assert.equal(audit[0].before_data.check_out, null);
  assert.equal(audit[0].after_data.check_out, '2026-12-06 14:00:00');
  assert.equal(audit[0].reason, 'نسيت تسجيل الانصراف');

  // overlapping manual record is rejected
  const fId = fatima.teacher_id;
  assert.throws(() => app.addRecord({ teacher_id: fId, date: '2026-12-06', check_in: '09:00', check_out: '11:00' }, 'x', admin), /OVERLAPPING_RECORD/);
  app.addRecord({ teacher_id: fId, date: '2026-12-06', check_in: '13:10', check_out: '13:40' }, 'جلسة إضافية', admin);
  assert.equal(app.teacherTotals({}).totals.find((t) => t.name === 'فاطمة أحمد').worked, 355);

  const subj = app.groupTotals('subject', {});
  assert.equal(subj.rows.length, 2);
});

test('absences are entered by hand only', async () => {
  setTime(6, 7, 5);
  const { app, admin } = await setup();
  const a = app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد', subject: 'رياضيات' }, admin);
  const b = app.createTeacher({ personal_no: '850101235', name: 'مريم علي', subject: 'علوم' }, admin);
  app.checkIn('850101234');
  setTime(8, 9, 0); // two working days later, nobody marked absent
  let tot = app.teacherTotals({}).totals;
  assert.equal(tot.find((t) => t.teacher_id === b.id).absent_days, 0);
  assert.equal(app.dashboard({}).kpi.absentToday, 0);
  assert.equal(app.dailySummary({}).rows.filter((r) => r.status === 'absent').length, 0);

  // mark both absent today: the one who came is skipped
  app.checkIn('850101234');
  const r = app.setAbsence({ date: '2026-12-08', teacher_ids: [a.id, b.id], notes: 'غياب' }, admin);
  assert.deepEqual(r, { changed: 1, skipped: 1 });
  assert.deepEqual(app.setAbsence({ date: '2026-12-08', teacher_ids: [b.id] }, admin), { changed: 0, skipped: 0 }); // already marked
  const day = app.absenceDay({ date: '2026-12-08' });
  assert.equal(day.rows.find((x) => x.teacher_id === b.id).absent, true);
  assert.equal(day.rows.find((x) => x.teacher_id === a.id).present, true);
  assert.equal(app.dashboard({}).kpi.absentToday, 1);
  tot = app.teacherTotals({}).totals;
  assert.equal(tot.find((t) => t.teacher_id === b.id).absent_days, 1);
  assert.equal(tot.find((t) => t.teacher_id === b.id).attendance_rate, 0);
  assert.equal(tot.find((t) => t.teacher_id === a.id).attendance_rate, 100);
  // a past day on a weekend can be marked too, and undone
  app.setAbsence({ date: '2026-12-05', teacher_ids: [b.id] }, admin);
  assert.equal(app.teacherTotals({ from: '2026-12-05', to: '2026-12-08' }).totals.find((t) => t.teacher_id === b.id).absent_days, 2);
  assert.deepEqual(app.setAbsence({ date: '2026-12-05', teacher_ids: [b.id], absent: false }, admin), { changed: 1, skipped: 0 });
  assert.equal(app.listAudit({ action: 'absence' }).length, 3);
  const la = app.listAbsences({ from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(la.map((x) => [x.name, x.date]), [['مريم علي', '2026-12-08']]);
  assert.throws(() => app.setAbsence({ date: 'x', teacher_ids: [b.id] }, admin), /INVALID_DATE/);
});

test('overtime after 7.5 hours, sessions and wipe', async () => {
  setTime(8, 6, 30);
  const { app, admin } = await setup();
  app.createTeacher({ personal_no: '850101999', name: 'سلمى' }, admin);
  app.checkIn('850101999');
  setTime(8, 14, 30); // 8h worked -> 30 min overtime
  const dash = app.dashboard({});
  assert.equal(dash.kpi.overtimeToday, 1);
  assert.equal(dash.overtimeToday[0].over, 30);
  app.checkOut('850101999');
  const day = app.dailySummary({ from: '2026-12-08', to: '2026-12-08' }).rows.find((r) => r.name === 'سلمى');
  assert.equal(day.worked, 480);
  assert.equal(day.overtime, 30);
  assert.equal(app.teacherTotals({}).totals[0].overtime, 30);
  assert.throws(() => app.createTeacher({ personal_no: '12345678', name: 'قصير' }, admin), /INVALID_ID/);

  const token = app.createSession(admin.id);
  assert.equal(app.sessionAdmin(token).id, admin.id);
  app.endSession(token);
  assert.throws(() => app.sessionAdmin(token), /AUTH_REQUIRED/);

  // account types: a limited account logs in normally but is not a full admin
  const lim = app.createAdmin({ username: 'Haifa', full_name: 'المديرة', password: 'pass123', role: 'limited' }, admin);
  assert.equal(lim.role, 'limited');
  assert.equal(app.login('Haifa', 'pass123').role, 'limited');
  assert.equal(app.sessionAdmin(app.createSession(lim.id)).role, 'limited');
  assert.equal(app.login('admin', 'secret123').role, 'full');
  assert.throws(() => app.updateAdmin(admin.id, { role: 'limited' }, admin), /LAST_ADMIN/); // the only full account
  app.updateAdmin(lim.id, { role: 'full' }, admin);
  assert.equal(app.listAdmins().find((a) => a.id === lim.id).role, 'full');
  app.updateAdmin(lim.id, { role: 'limited' }, admin);

  // login duration: stays valid until the configured number of hours has passed, even while active
  app.setSettings({ adminSessionHours: 2 }, admin);
  setTime(8, 9, 0);
  const t2 = app.createSession(admin.id);
  setTime(8, 10, 30); assert.equal(app.sessionAdmin(t2).id, admin.id);
  setTime(8, 10, 59); assert.equal(app.sessionAdmin(t2).id, admin.id);
  setTime(8, 11, 1); assert.throws(() => app.sessionAdmin(t2), /SESSION_EXPIRED/);
  const t3 = app.createSession(admin.id);
  setTime(8, 20, 0); assert.throws(() => app.sessionAdmin(t3), /SESSION_EXPIRED/);
  app.setSettings({ adminSessionHours: 0 }, admin);
  const t4 = app.createSession(admin.id);
  setTime(20, 9, 0); assert.equal(app.sessionAdmin(t4).id, admin.id); // 0 = until logout

  assert.throws(() => app.wipeAll(admin, 'bad'), /WRONG_PASSWORD/);
  app.wipeAll(admin, 'secret123');
  assert.equal(app.listTeachers().length, 0);
  assert.equal(app.listCycles().length, 1); // working hours are kept
  assert.equal(app.getWork().overtime_after, 450);
  const w = app.setWork({ start_time: '07:30', overtime_after: 480 }, admin);
  assert.equal(w.start_time, '07:30');
  assert.equal(w.overtime_after, 480);
  assert.ok(app.login('admin', 'secret123'));
});

test('import preview detects duplicates and invalid ids', async () => {
  const { app, admin } = await setup();
  app.createTeacher({ personal_no: '111111111', name: 'موجود' }, admin);
  const rows = [
    { personal_no: '111111111', name: 'موجود محدث', school: 'مدرسة أ' },
    { personal_no: '222222222', name: 'جديد' },
    { personal_no: '222222222', name: 'مكرر' },
    { personal_no: 'abc', name: 'خطأ' },
    { personal_no: '333333333', name: '' },
  ];
  const p = app.previewImport(rows);
  assert.deepEqual(p.summary, { total: 5, new: 1, exists: 1, duplicate_in_file: 1, invalid: 2 });
  const r = app.commitImport(rows, { mode: 'update' }, admin);
  assert.deepEqual(r, { added: 1, updated: 1, skipped: 3 });
  assert.equal(app.findTeacherByNo('111111111').school, 'مدرسة أ');
  assert.throws(() => app.createTeacher({ personal_no: '222222222', name: 'x' }, admin), /DUPLICATE_ID/);
});

test('encrypted persistence survives reopen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rasd-'));
  const file = path.join(dir, 'rasd.db');
  const key = crypto.randomBytes(32);
  const { app, admin, store } = await setup(file, key);
  app.createTeacher({ personal_no: '444444444', name: 'محفوظة' }, admin);
  store.close();
  const raw = fs.readFileSync(file);
  assert.ok(!raw.includes(Buffer.from('444444444')));
  const s2 = await Store.open({ file, key });
  const app2 = new Rasd(s2, { clock: () => clockNow });
  assert.equal(app2.findTeacherByNo('444444444').name, 'محفوظة');
  assert.ok(app2.login('admin', 'secret123'));
  assert.throws(() => app2.login('admin', 'nope'), /INVALID_LOGIN/);
  await assert.rejects(Store.open({ file, key: crypto.randomBytes(32) }));
});

test('late reasons', async () => {
  setTime(6, 7, 10);
  const { app, admin } = await setup();
  const a = app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد' }, admin);
  const b = app.createTeacher({ personal_no: '850101235', name: 'مريم علي' }, admin);
  app.checkIn('850101234'); // 07:10 – on time (late only after 07:10)
  setTime(6, 7, 11); app.checkIn('850101235'); // late
  let day = app.lateDay({ date: '2026-12-06' });
  assert.equal(day.threshold, '07:10');
  assert.deepEqual(day.rows.map((r) => r.teacher_id), [b.id]);
  assert.equal(day.rows[0].reason, null);
  assert.deepEqual(app.setLateReason({ date: '2026-12-06', teacher_ids: [b.id], reason: 'ازدحام مروري', notes: 'شارع' }, admin), { changed: 1 });
  app.setLateReason({ date: '2026-12-06', teacher_ids: [b.id], reason: 'موعد طبي' }, admin); // update
  day = app.lateDay({ date: '2026-12-06' });
  assert.equal(day.rows[0].reason, 'موعد طبي');
  const row = app.dailySummary({ from: '2026-12-06', to: '2026-12-06' }).rows.find((r) => r.teacher_id === b.id);
  assert.equal(row.late_reason, 'موعد طبي');
  const lr = app.listAttendance({ from: '2026-12-06', to: '2026-12-06' });
  assert.equal(lr.find((r) => r.teacher_id === b.id).late_reason, 'موعد طبي');
  assert.equal(lr.find((r) => r.teacher_id === a.id).late_reason, null);
  app.setLateReason({ date: '2026-12-06', teacher_ids: [b.id], reason: '' }, admin);
  assert.equal(app.lateDay({ date: '2026-12-06' }).rows[0].reason, null);
  assert.equal(app.listAudit({ action: 'late.' }).length, 3);
});

test('kiosk asks late teachers for a reason', async () => {
  setTime(6, 7, 30);
  const { app, admin } = await setup();
  const a = app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد' }, admin);
  assert.equal(app.kioskLookup('850101234').lateMinutes, 30);
  const r = app.checkIn('850101234', { lateReason: 'ازدحام مروري', lateNotes: 'حادث' });
  assert.equal(r.lateMinutes, 30); assert.equal(r.lateReason, 'ازدحام مروري');
  const day = app.lateDay({ date: '2026-12-06' });
  assert.equal(day.rows[0].reason, 'ازدحام مروري'); assert.equal(day.rows[0].notes, 'حادث');
  setTime(6, 9, 0); app.checkOut('850101234');
  assert.equal(app.kioskLookup('850101234').lateMinutes, 0); // second check-in of the day is never late
  setTime(6, 7, 5);
  const b = app.createTeacher({ personal_no: '850101235', name: 'مريم' }, admin);
  assert.equal(app.kioskLookup('850101235').lateMinutes, 0);
  const r2 = app.checkIn('850101235', { lateReason: 'x' }); // on time: reason ignored
  assert.equal(r2.lateReason, null);
  assert.equal(app.lateDay({ date: '2026-12-06' }).rows.length, 1);
  assert.ok(a && b);
});

test('kiosk asks for a reason when leaving before the end of the day', async () => {
  setTime(6, 7, 0);
  const { app, admin } = await setup();
  const a = app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد' }, admin);
  app.checkIn('850101234');
  setTime(6, 11, 30);
  assert.equal(app.kioskLookup('850101234').earlyMinutes, 150);
  const r = app.checkOut('850101234', { earlyReason: 'انتهاء التصحيح', earlyNotes: 'x' });
  assert.equal(r.earlyMinutes, 150); assert.equal(r.earlyReason, 'انتهاء التصحيح');
  const row = app.dailySummary({ from: '2026-12-06', to: '2026-12-06' }).rows.find((x) => x.teacher_id === a.id);
  assert.equal(row.early_reason, 'انتهاء التصحيح'); assert.equal(row.early_notes, 'x');
  // admin can change or clear it
  const rec = app.listAttendance({})[0];
  assert.equal(rec.early_reason, 'انتهاء التصحيح');
  app.updateRecord(rec.id, { early_reason: 'موعد طبي' }, 'تصحيح', admin);
  assert.equal(app.getRecord(rec.id).early_reason, 'موعد طبي');
  assert.equal(app.getRecord(rec.id).early_notes, 'x');
  app.updateRecord(rec.id, { early_reason: '' }, 'تصحيح', admin);
  assert.equal(app.getRecord(rec.id).early_reason, null);
  // at or after 14:00 no question and the reason is ignored
  setTime(6, 12, 0); app.checkIn('850101234');
  setTime(6, 14, 0);
  assert.equal(app.kioskLookup('850101234').earlyMinutes, 0);
  assert.equal(app.checkOut('850101234', { earlyReason: 'x' }).earlyReason, null);
});

test('a full admin can delete a teacher with records; a limited account cannot', async () => {
  setTime(6, 7, 30);
  const { app, admin } = await setup();
  const a = app.createTeacher({ personal_no: '850101234', name: 'فاطمة أحمد' }, admin);
  const b = app.createTeacher({ personal_no: '850101235', name: 'مريم علي' }, admin);
  app.checkIn('850101234'); app.checkIn('850101235');
  app.setLateReason({ date: '2026-12-06', teacher_ids: [a.id], reason: 'ازدحام مروري' }, admin);
  const lim = app.createAdmin({ username: 'Haifa', full_name: 'المديرة', password: 'pass123', role: 'limited' }, admin);
  assert.throws(() => app.deleteTeacher(a.id, 'x', app.listAdmins().find((x) => x.id === lim.id)), /TEACHER_HAS_RECORDS/);
  app.deleteTeacher(a.id, 'خطأ في الإدخال', admin);
  assert.equal(app.getTeacher(a.id), null);
  assert.equal(app.listAttendance({}).filter((r) => r.teacher_id === a.id).length, 0);
  assert.equal(app.listAttendance({}).filter((r) => r.teacher_id === b.id).length, 1);
  assert.equal(app.lateDay({ date: '2026-12-06' }).rows.map((r) => r.teacher_id).join(), String(b.id));
});
