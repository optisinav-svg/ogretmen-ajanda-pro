function asDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') {
    const result = value.toDate();
    return result instanceof Date && !Number.isNaN(result.getTime()) ? result : null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const result = new Date(value);
    return Number.isNaN(result.getTime()) ? null : result;
  }
  if (Number.isFinite(value.seconds)) return new Date(value.seconds * 1000);
  return null;
}

function dateKey(value) {
  const date = asDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatAnnouncementDate(value) {
  const key = dateKey(value);
  return key ? `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}` : '';
}

function formatAnnouncementTime(value) {
  const date = asDate(value);
  return date ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '';
}

function sortAnnouncements(items, direction = 'asc') {
  const factor = direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const aTime = asDate(a.gonderimZamani)?.getTime() || 0;
    const bTime = asDate(b.gonderimZamani)?.getTime() || 0;
    return factor * (aTime - bTime) || String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function groupAnnouncementsByDate(items) {
  const groups = [];
  let current = null;
  for (const item of sortAnnouncements(items)) {
    const key = dateKey(item.gonderimZamani) || 'tarih-yok';
    if (!current || current.key !== key) {
      current = { key, label: key === 'tarih-yok' ? 'Tarih yok' : formatAnnouncementDate(item.gonderimZamani), items: [] };
      groups.push(current);
    }
    current.items.push(item);
  }
  return groups;
}

function getAnnouncementStudentEligibility(student, links = []) {
  const link = links.find(item => item.durum === 'active'
    && item.ogrenciKayitId === student.id
    && item.sinifId === student.sinifId
    && Number(item.donemYili) === Number(student.donemYili));
  if (!link) return { selectable: false, label: 'Hesap eşleşmemiş' };
  if (typeof link.ogrenciUid !== 'string' || !link.ogrenciUid) return { selectable: false, label: 'Eşleşme hesabı eksik' };
  if (link.izinler?.duyurular !== true) return { selectable: false, label: 'Eşleşmiş · Duyurular izni kapalı' };
  return { selectable: true, label: 'Duyuru izni açık' };
}

function resolveAnnouncementRecipients({ targetType, schoolId, classId, selectedStudentIds = [], students = [], links = [] }) {
  let candidates = students;
  if (targetType === 'school') {
    candidates = students.filter(student => String(student.schoolKey || student.okulId || student.sinif?.okulId || '') === String(schoolId || ''));
  } else if (targetType === 'class') {
    candidates = students.filter(student => String(student.sinifId || '') === String(classId || ''));
  } else if (targetType === 'students') {
    const selected = new Set(selectedStudentIds.map(String));
    candidates = students.filter(student => String(student.sinifId || '') === String(classId || '') && selected.has(String(student.id)));
  } else {
    return [];
  }

  const result = [];
  const seen = new Set();
  for (const student of candidates) {
    if (seen.has(String(student.id))) continue;
    const eligibility = getAnnouncementStudentEligibility(student, links);
    const link = links.find(item => item.durum === 'active'
      && item.ogrenciKayitId === student.id
      && item.sinifId === student.sinifId
      && Number(item.donemYili) === Number(student.donemYili)
      && typeof item.ogrenciUid === 'string' && item.ogrenciUid.length > 0
      && item.izinler?.duyurular === true);
    if (!eligibility.selectable || !link) continue;
    const recipientKey = String(link.ogrenciUid || student.id);
    if (seen.has(recipientKey)) continue;
    seen.add(recipientKey);
    result.push({ student, link });
  }
  return result;
}

module.exports = {
  asDate,
  dateKey,
  formatAnnouncementDate,
  formatAnnouncementTime,
  sortAnnouncements,
  groupAnnouncementsByDate,
  getAnnouncementStudentEligibility,
  resolveAnnouncementRecipients,
};
