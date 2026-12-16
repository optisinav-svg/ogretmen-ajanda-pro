const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatAnnouncementDate,
  formatAnnouncementTime,
  groupAnnouncementsByDate,
  getAnnouncementStudentEligibility,
  resolveAnnouncementRecipients,
} = require('../utils/announcements');

test('duyuru tarihi ve saati gg/aa/yyyy ve HH:mm olarak gösterilir', () => {
  const value = new Date(2026, 11, 15, 9, 7);
  assert.equal(formatAnnouncementDate(value), '15/12/2026');
  assert.equal(formatAnnouncementTime(value), '09:07');
});

test('duyurular eski tarihten yeniye sıralanır ve gün değişiminde ayrı grup açılır', () => {
  const items = [
    { id: 'b', gonderimZamani: new Date(2026, 11, 16, 8, 10) },
    { id: 'a', gonderimZamani: new Date(2026, 11, 15, 14, 5) },
    { id: 'c', gonderimZamani: new Date(2026, 11, 16, 9, 0) },
  ];
  const groups = groupAnnouncementsByDate(items);
  assert.deepEqual(groups.map(group => group.label), ['15/12/2026', '16/12/2026']);
  assert.deepEqual(groups[1].items.map(item => item.id), ['b', 'c']);
});

test('okul, sınıf ve öğrenci hedeflerinde yalnızca aktif ve Duyurular izni açık eşleşmeler alıcı olur', () => {
  const students = [
    { id: 's1', sinifId: 'c1', okulId: 'o1', donemYili: 2026 },
    { id: 's2', sinifId: 'c1', okulId: 'o1', donemYili: 2026 },
    { id: 's3', sinifId: 'c2', okulId: 'o1', donemYili: 2026 },
    { id: 's4', sinifId: 'c3', okulId: 'o2', donemYili: 2026 },
  ];
  const links = [
    { id: 'l1', ogrenciUid: 'u1', ogrenciUid: 'u1', ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: true } },
    { id: 'l2', ogrenciUid: 'u2', ogrenciKayitId: 's2', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: false } },
    { id: 'l3', ogrenciUid: 'u3', ogrenciKayitId: 's3', sinifId: 'c2', donemYili: 2026, durum: 'revoked', izinler: { duyurular: true } },
    { id: 'l4', ogrenciUid: 'u4', ogrenciKayitId: 's4', sinifId: 'c3', donemYili: 2026, durum: 'active', izinler: { duyurular: true } },
  ];
  assert.deepEqual(resolveAnnouncementRecipients({ targetType: 'school', schoolId: 'o1', students, links }).map(x => x.student.id), ['s1']);
  assert.deepEqual(resolveAnnouncementRecipients({ targetType: 'class', classId: 'c1', students, links }).map(x => x.student.id), ['s1']);
  assert.deepEqual(resolveAnnouncementRecipients({ targetType: 'students', classId: 'c1', selectedStudentIds: ['s1', 's2'], students, links }).map(x => x.student.id), ['s1']);
});

test('eski bağlantıda Duyurular alanı yoksa erişim kapalı kabul edilir', () => {
  const recipients = resolveAnnouncementRecipients({
    targetType: 'class',
    classId: 'c1',
    students: [{ id: 's1', sinifId: 'c1', okulId: 'o1', donemYili: 2026 }],
    links: [{ ogrenciUid: 'u1', ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { kitaplar: true } }],
  });
  assert.deepEqual(recipients, []);
});


test('Sınıf listesinde eşleşmeyen veya Duyurular izni kapalı öğrenci işaretlenemez', () => {
  const student = { id: 's1', sinifId: 'c1', donemYili: 2026 };
  assert.deepEqual(getAnnouncementStudentEligibility(student, []), {
    selectable: false, label: 'Hesap eşleşmemiş',
  });
  assert.deepEqual(getAnnouncementStudentEligibility(student, [{
    ogrenciUid: 'u1', ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: false },
  }]), { selectable: false, label: 'Eşleşmiş · Duyurular izni kapalı' });
  assert.deepEqual(getAnnouncementStudentEligibility(student, [{
    ogrenciUid: 'u1', ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: true },
  }]), { selectable: true, label: 'Duyuru izni açık' });
});


test('Öğrenci UID alanı olmayan eşleşme listede alıcı seçilemez', () => {
  const student = { id: 's1', sinifId: 'c1', donemYili: 2026 };
  assert.deepEqual(getAnnouncementStudentEligibility(student, [{
    ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: true },
  }]), { selectable: false, label: 'Eşleşme hesabı eksik' });
  assert.deepEqual(resolveAnnouncementRecipients({
    targetType: 'class', classId: 'c1', students: [student], links: [{
      ogrenciKayitId: 's1', sinifId: 'c1', donemYili: 2026, durum: 'active', izinler: { duyurular: true },
    }],
  }), []);
});
