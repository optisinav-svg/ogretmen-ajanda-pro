const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeStudentName,
  normalizeStudentEmail,
  studentSeasonLabel,
  buildStudentProfile,
} = require('../utils/studentRegistration');

test('student registration normalizes a full name and email', () => {
  assert.equal(normalizeStudentName('  Ayşe   Yılmaz  '), 'Ayşe Yılmaz');
  assert.equal(normalizeStudentEmail('  Student@Example.COM '), 'student@example.com');
});

test('student profile uses the student role and omits teacher-only fields', () => {
  const profile = buildStudentProfile({
    name: 'Deniz Öğrenci',
    email: 'DENIZ@example.com ',
    createdAt: '2026-12-18T00:00:00.000Z',
  });

  assert.deepEqual(profile, {
    kullaniciAdi: 'Deniz Öğrenci',
    eposta: 'deniz@example.com',
    rol: 'ogrenci',
    olusturulmaTarihi: '2026-12-18T00:00:00.000Z',
  });
  assert.equal(Object.hasOwn(profile, 'brans'), false);
  assert.equal(Object.hasOwn(profile, 'sezon'), false);
});

test('student season label follows the application period start year', () => {
  assert.equal(studentSeasonLabel(2026), '2026-2027');
});

test('student name length matches the Firestore profile rule', () => {
  assert.throws(() => buildStudentProfile({ name: 'A', email: 'a@example.com' }), /2 ile 80/);
  assert.throws(() => buildStudentProfile({ name: 'A'.repeat(81), email: 'a@example.com' }), /2 ile 80/);
});
