const normalizeStudentName = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
const normalizeStudentEmail = value => String(value ?? '').trim().toLowerCase();
const studentSeasonLabel = startYear => `${Number(startYear)}-${Number(startYear) + 1}`;

const buildStudentProfile = ({ name, email, createdAt }) => {
  const kullaniciAdi = normalizeStudentName(name);
  const eposta = normalizeStudentEmail(email);
  if (kullaniciAdi.length < 2 || kullaniciAdi.length > 80) {
    throw new Error('Ad soyad 2 ile 80 karakter arasında olmalıdır.');
  }
  if (!eposta) throw new Error('E-posta adresi boş olamaz.');

  return {
    kullaniciAdi,
    eposta,
    rol: 'ogrenci',
    olusturulmaTarihi: String(createdAt || new Date().toISOString()),
  };
};

module.exports = {
  normalizeStudentName,
  normalizeStudentEmail,
  studentSeasonLabel,
  buildStudentProfile,
};
