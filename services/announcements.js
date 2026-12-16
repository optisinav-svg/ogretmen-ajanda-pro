import {
  collection, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';

const COLLECTION = 'duyuruTeslimatlari';
const SAFE_BATCH_SIZE = 3; // Rules her alıcı için bağlantı + öğrenci + sınıf kayıtlarını doğrular; küçük grup erişim çağrısı sınırını korur.

function currentUid() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Duyuru göndermek veya okumak için oturum açın.');
  return uid;
}

export async function sendAnnouncementToRecipients({ text, recipients, teacherName, target }) {
  const teacherUid = currentUid();
  const normalizedText = String(text || '').trim();
  if (!normalizedText) throw new Error('Duyuru metnini yazın.');
  if (normalizedText.length > 2000) throw new Error('Duyuru metni 2000 karakteri geçemez.');
  if (!Array.isArray(recipients) || !recipients.length) throw new Error('Duyuruyu alacak izinli öğrenci bulunamadı.');

  for (const { student, link } of recipients) {
    if (link.ogretmenUid !== teacherUid || link.durum !== 'active'
      || link.ogrenciKayitId !== student.id || link.sinifId !== student.sinifId
      || Number(link.donemYili) !== Number(student.donemYili)
      || link.id !== `${teacherUid}__${link.ogrenciUid}__${student.sinifId}`
      || link.izinler?.duyurular !== true || !link.ogrenciUid) {
      throw new Error('Öğrenci bağlantısı eksik veya Duyurular izni kapalı; gönderim yapılmadı. Listeyi yenileyip tekrar deneyin.');
    }
  }

  const messageId = doc(collection(db, COLLECTION)).id;
  let sentCount = 0;
  for (let offset = 0; offset < recipients.length; offset += SAFE_BATCH_SIZE) {
    const chunk = recipients.slice(offset, offset + SAFE_BATCH_SIZE);
    const batch = writeBatch(db);
    for (const recipient of chunk) {
      const { student, link } = recipient;
      const ref = doc(collection(db, COLLECTION));
      batch.set(ref, {
        uid: teacherUid,
        ogretmenUid: teacherUid,
        ogretmenHesapAdi: String(teacherName || '').slice(0, 80),
        ogrenciUid: link.ogrenciUid,
        ogrenciKayitId: student.id,
        ogrenciAdSoyad: String(student.adSoyad || [student.ad, student.soyad].filter(Boolean).join(' ') || link.ogrenciAd || 'Öğrenci').slice(0, 100),
        baglantiId: link.id,
        sinifId: student.sinifId,
        sinifAd: String(student.sinifAd || link.sinifAd || '').slice(0, 100),
        okulId: String(student.okulId || student.sinif?.okulId || ''),
        okulAd: String(student.okulAd || student.sinif?.okulAd || link.okulAd || '').slice(0, 120),
        donemYili: Number(link.donemYili),
        mesajId: messageId,
        hedefTuru: String(target?.tur || 'ogrenciler'),
        hedefAdi: String(target?.ad || '').slice(0, 120),
        metin: normalizedText,
        gonderimZamani: serverTimestamp(),
        teslimEdildi: true,
        okundu: false,
        okunduZamani: null,
      });
    }
    try {
      await batch.commit();
      sentCount += chunk.length;
    } catch (error) {
      error.sentCount = sentCount;
      error.totalCount = recipients.length;
      throw error;
    }
  }
  return { messageId, sentCount };
}

export async function loadTeacherAnnouncements() {
  const uid = currentUid();
  const snapshot = await getDocs(query(
    collection(db, COLLECTION),
    where('ogretmenUid', '==', uid),
    orderBy('gonderimZamani', 'desc'),
  ));
  return snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
}

export async function loadStudentAnnouncements() {
  const uid = currentUid();
  const snapshot = await getDocs(query(
    collection(db, COLLECTION),
    where('ogrenciUid', '==', uid),
    orderBy('gonderimZamani', 'desc'),
  ));
  return snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
}

export async function markAnnouncementRead(item) {
  const uid = currentUid();
  if (!item || item.ogrenciUid !== uid) throw new Error('Bu duyuru bu öğrenci hesabına ait değil.');
  if (item.okundu) return;
  await updateDoc(doc(db, COLLECTION, item.id), {
    okundu: true,
    okunduZamani: serverTimestamp(),
  });
}
