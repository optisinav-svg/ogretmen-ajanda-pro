import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator
} from 'react-native';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
  sendEmailVerification,
  reload,
  getIdToken,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { donemYiliBugun } from '../utils/donem';
const {
  normalizeStudentEmail,
  normalizeStudentName,
  studentSeasonLabel,
  buildStudentProfile,
} = require('../utils/studentRegistration');

const buYil = new Date().getFullYear();
const SEZONLAR = [
  `${buYil - 1}/${buYil}`,
  `${buYil}/${buYil + 1}`,
  `${buYil + 1}/${buYil + 2}`,
  `${buYil + 2}/${buYil + 3}`,
];

const BRANSLAR = [
  'Türkçe', 'Matematik', 'Fen Bilimleri', 'Sosyal Bilgiler',
  'İngilizce', 'Tarih', 'Coğrafya', 'Fizik', 'Kimya', 'Biyoloji',
  'Edebiyat', 'Felsefe', 'Din Kültürü', 'Müzik', 'Görsel Sanatlar',
  'Beden Eğitimi', 'Bilişim Teknolojileri', 'Diğer'
];

export default function KayitEkrani({ navigation, route }) {
  const rol = route?.params?.rol === 'ogrenci' ? 'ogrenci' : 'ogretmen';
  const ogrenciKaydi = rol === 'ogrenci';
  const mevcutHesabiTamamla = route?.params?.devamEt === true;
  const parametreEpostasi = normalizeStudentEmail(route?.params?.eposta || '');
  const sezonYili = donemYiliBugun();
  const ogrenciSezonEtiketi = studentSeasonLabel(sezonYili);
  const adimSayisi = ogrenciKaydi ? 2 : 4;
  const parametreAdSoyad = normalizeStudentName(route?.params?.adSoyad || auth.currentUser?.displayName || '');

  const [adim, setAdim] = useState(1);
  const [sezon, setSezon] = useState('');
  const [brans, setBrans] = useState('');
  const [kullaniciAdi, setKullaniciAdi] = useState(parametreAdSoyad);
  const [eposta, setEposta] = useState(parametreEpostasi);
  const [sifre, setSifre] = useState('');
  const [sifreTekrar, setSifreTekrar] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);
  const [dogrulamaBekliyor, setDogrulamaBekliyor] = useState(false);
  const [dogrulamaEpostasi, setDogrulamaEpostasi] = useState(parametreEpostasi);

  const mevcutOgrenciHesabiniTamamla = async (e, parola) => {
    if (mevcutHesabiTamamla) {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Oturum doğrulaması sona ermiş. Giriş ekranından yeniden giriş yapın.');
      }
      const oturumEpostasi = normalizeStudentEmail(user.email || '');
      if (!oturumEpostasi || oturumEpostasi !== e) {
        throw new Error('Açık oturumun e-posta adresi kayıt ekranındaki adresle eşleşmiyor. Güvenlik için kayıt durduruldu.');
      }
      return user;
    }

    try {
      const sonuc = await createUserWithEmailAndPassword(auth, e, parola);
      return sonuc.user;
    } catch (kayitHatasi) {
      if (kayitHatasi?.code !== 'auth/email-already-in-use') throw kayitHatasi;

      try {
        const sonuc = await signInWithEmailAndPassword(auth, e, parola);
        return sonuc.user;
      } catch (girisHatasi) {
        if (
          girisHatasi?.code === 'auth/invalid-credential' ||
          girisHatasi?.code === 'auth/wrong-password' ||
          girisHatasi?.code === 'auth/user-not-found'
        ) {
          throw new Error('Bu e-posta için bir Firebase hesabı var, ancak girilen parola bu hesapla eşleşmedi. Giriş ekranındaki “Şifremi unuttum” seçeneğini kullanın. Hesap silinmedi.');
        }
        throw girisHatasi;
      }
    }
  };

  const dogrulanmisOgrenciProfiliniOlustur = async (user, nameValue) => {
    await reload(user);
    if (!user.emailVerified) {
      throw new Error('E-posta henüz doğrulanmamış. Gelen kutusu ve spam klasörünü kontrol edin.');
    }
    await getIdToken(user, true);

    const profilRef = doc(db, 'kullanicilar', user.uid);
    const profilSnap = await getDoc(profilRef);
    if (profilSnap.exists()) {
      if (profilSnap.get('rol') === 'ogrenci') {
        setDogrulamaBekliyor(false);
        navigation.replace('OgrenciAnaSayfa');
        return;
      }
      await signOut(auth);
      setDogrulamaBekliyor(false);
      Alert.alert(
        'Bu e-posta başka bir hesapta kayıtlı',
        'Mevcut kullanıcı profiline dokunmadım. Hesap türü farklı olduğu için öğrenci profili oluşturulmadı. Giriş ekranından kayıtlı hesabınızı kullanın.'
      );
      return;
    }

    const adSoyad = normalizeStudentName(nameValue || user.displayName || '');
    const profil = buildStudentProfile({
      name: adSoyad,
      email: user.email || dogrulamaEpostasi || eposta,
      createdAt: user.metadata?.creationTime || new Date().toISOString(),
    });
    await setDoc(profilRef, profil);
    setDogrulamaBekliyor(false);
    navigation.replace('OgrenciAnaSayfa');
  };

  const ogrenciDogrulamasiniBaslat = async (user, adSoyad) => {
    const profilSnap = await getDoc(doc(db, 'kullanicilar', user.uid));
    if (profilSnap.exists()) {
      if (profilSnap.get('rol') !== 'ogrenci') {
        await signOut(auth);
        Alert.alert(
          'Bu e-posta başka bir hesapta kayıtlı',
          'Mevcut kullanıcı profiline dokunmadım. Hesap türü farklı olduğu için öğrenci profili oluşturulmadı. Giriş ekranından kayıtlı hesabınızı kullanın.'
        );
        return;
      }
      await reload(user);
      setDogrulamaEpostasi(normalizeStudentEmail(user.email || eposta));
      if (user.emailVerified) {
        await getIdToken(user, true);
        navigation.replace('OgrenciAnaSayfa');
        return;
      }
      await sendEmailVerification(user);
      setDogrulamaBekliyor(true);
      return;
    }

    await updateProfile(user, { displayName: adSoyad });
    await reload(user);
    setDogrulamaEpostasi(normalizeStudentEmail(user.email || eposta));
    if (user.emailVerified) {
      await getIdToken(user, true);
      await dogrulanmisOgrenciProfiliniOlustur(user, adSoyad);
      return;
    }
    await sendEmailVerification(user);
    setDogrulamaBekliyor(true);
  };

  const ogrenciKaydiniTamamla = async () => {
    const adSoyad = normalizeStudentName(kullaniciAdi);
    const temizEposta = normalizeStudentEmail(eposta);
    if (adSoyad.length < 2 || adSoyad.length > 80) {
      Alert.alert('Ad ve soyad gerekli', 'Ad ve soyad 2 ile 80 karakter arasında olmalıdır.');
      return;
    }
    if (!temizEposta) {
      Alert.alert('E-posta gerekli', 'Lütfen e-posta adresinizi yazın.');
      return;
    }
    if (!mevcutHesabiTamamla && (!sifre || !sifreTekrar)) {
      Alert.alert('Parola gerekli', 'Lütfen parolanızı iki alana da yazın.');
      return;
    }
    if (!mevcutHesabiTamamla && sifre !== sifreTekrar) {
      Alert.alert('Parolalar eşleşmiyor', 'İki parola alanındaki yazıları kontrol edin.');
      return;
    }
    if (!mevcutHesabiTamamla && sifre.length < 6) {
      Alert.alert('Parola kısa', 'Parola en az 6 karakter olmalıdır.');
      return;
    }

    setYukleniyor(true);
    try {
      const user = await mevcutOgrenciHesabiniTamamla(temizEposta, sifre);
      await ogrenciDogrulamasiniBaslat(user, adSoyad);
    } catch (hata) {
      let mesaj = 'Öğrenci kaydı tamamlanamadı. Firebase hesabı silinmedi; aynı e-posta ve parola ile devam edin.';
      if (hata?.message?.includes('Şifremi unuttum')) {
        mesaj = hata.message;
      } else if (hata?.code === 'auth/invalid-email') {
        mesaj = 'Geçerli bir e-posta adresi yazın.';
      } else if (hata?.code === 'auth/weak-password') {
        mesaj = 'Parola en az 6 karakter olmalıdır.';
      } else if (hata?.code === 'auth/too-many-requests') {
        mesaj = 'Kısa sürede çok fazla doğrulama isteği gönderildi. Bir süre bekleyip aynı hesapla yeniden deneyin.';
      } else if (hata?.code === 'auth/network-request-failed') {
        mesaj = 'İnternet bağlantısı kurulamadı. Firebase hesabı oluştuysa silinmez; bağlantı düzeldikten sonra giriş ekranından aynı hesapla devam edin.';
      } else if (hata?.code === 'permission-denied' || hata?.code === 'firestore/permission-denied') {
        mesaj = 'E-posta doğrulanmış olsa da öğrenci profili güvenlik kuralı nedeniyle kaydedilemedi. Hesap silinmedi. Yeni e-posta ile tekrar kayıt açmayın; aynı hesapla giriş yapıp profili tamamlayın.';
      } else if (hata?.message?.includes('Oturum doğrulaması') || hata?.message?.includes('Açık oturumun')) {
        mesaj = hata.message;
      } else if (hata?.message?.includes('E-posta henüz doğrulanmamış')) {
        mesaj = hata.message;
      }
      Alert.alert('Kayıt tamamlanamadı', mesaj);
    } finally {
      setYukleniyor(false);
    }
  };

  const dogrulamayiKontrolEt = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Oturum bulunamadı', 'Giriş ekranına dönüp aynı e-posta ve parola ile giriş yapın.');
      navigation.replace('Giris');
      return;
    }
    setYukleniyor(true);
    try {
      await dogrulanmisOgrenciProfiliniOlustur(user, kullaniciAdi || user.displayName);
    } catch (hata) {
      Alert.alert('Doğrulama kontrol edilemedi', hata?.message || 'İnternet bağlantınızı kontrol edip tekrar deneyin.');
    } finally {
      setYukleniyor(false);
    }
  };

  const dogrulamaEpostasiniYenidenGonder = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Oturum bulunamadı', 'Giriş ekranına dönüp aynı e-posta ve parola ile giriş yapın.');
      navigation.replace('Giris');
      return;
    }
    setYukleniyor(true);
    try {
      await reload(user);
      if (user.emailVerified) {
        await getIdToken(user, true);
        await dogrulanmisOgrenciProfiliniOlustur(user, kullaniciAdi || user.displayName);
      } else {
        await sendEmailVerification(user);
        Alert.alert('E-posta gönderildi', 'Yeni doğrulama bağlantısı e-posta adresinize gönderildi. Gelen kutusu ve spam klasörünü kontrol edin.');
      }
    } catch (hata) {
      const mesaj = hata?.code === 'auth/too-many-requests'
        ? 'Kısa sürede çok fazla e-posta istendi. Lütfen biraz bekleyip yeniden deneyin.'
        : hata?.message || 'Doğrulama e-postası gönderilemedi.';
      Alert.alert('İşlem tamamlanamadı', mesaj);
    } finally {
      setYukleniyor(false);
    }
  };

  const girisEkraninaDon = async () => {
    setYukleniyor(true);
    try { await signOut(auth); } catch (_) {}
    navigation.replace('Giris');
  };

  const ogretmenKaydiOlustur = async () => {
    if (!eposta || !sifre || !sifreTekrar) {
      Alert.alert('Hata', 'Lütfen tüm alanları doldurun.');
      return;
    }
    if (sifre !== sifreTekrar) {
      Alert.alert('Hata', 'Şifreler eşleşmiyor.');
      return;
    }
    if (sifre.length < 6) {
      Alert.alert('Hata', 'Şifre en az 6 karakter olmalıdır.');
      return;
    }

    setYukleniyor(true);
    try {
      const temizEposta = normalizeStudentEmail(eposta);
      const adSoyad = normalizeStudentName(kullaniciAdi);
      const sonuc = await createUserWithEmailAndPassword(auth, temizEposta, sifre);
      await updateProfile(sonuc.user, { displayName: adSoyad });
      await setDoc(doc(db, 'kullanicilar', sonuc.user.uid), {
        kullaniciAdi: adSoyad,
        brans,
        sezon,
        rol: 'ogretmen',
        eposta: temizEposta,
        olusturulmaTarihi: new Date().toISOString(),
      });
      Alert.alert('Kayıt tamamlandı', 'Öğretmen hesabı oluşturuldu. Giriş ekranından devam edebilirsiniz.');
      navigation.replace('Giris');
    } catch (hata) {
      let mesaj = 'Kayıt oluşturulamadı.';
      if (hata.code === 'auth/email-already-in-use') mesaj = 'Bu e-posta zaten kayıtlı.';
      else if (hata.code === 'auth/invalid-email') mesaj = 'Geçersiz e-posta adresi.';
      else if (hata.code === 'permission-denied' || hata.code === 'firestore/permission-denied') {
        mesaj = 'Öğretmen profili kaydedilemedi. Mevcut Firebase kuralı öğretmen hesaplarında doğrulanmış e-posta istiyor; bu işlem doğrulama e-postası göndermedi. Firebase hesabı silinmedi.';
      }
      Alert.alert('Kayıt Hatası', mesaj);
    } finally {
      setYukleniyor(false);
    }
  };

  const sonrakiAdim = () => {
    if (ogrenciKaydi) {
      const adSoyad = normalizeStudentName(kullaniciAdi);
      if (adSoyad.length < 2 || adSoyad.length > 80) {
        Alert.alert('Ad ve soyad gerekli', 'Ad ve soyad 2 ile 80 karakter arasında olmalıdır.');
        return;
      }
      setKullaniciAdi(adSoyad);
      setAdim(2);
      return;
    }

    if (adim === 1 && !sezon) { Alert.alert('Hata', 'Lütfen bir eğitim sezonu seçin.'); return; }
    if (adim === 2 && !brans) { Alert.alert('Hata', 'Lütfen branşınızı seçin.'); return; }
    if (adim === 3 && !kullaniciAdi) { Alert.alert('Hata', 'Lütfen kullanıcı adı girin.'); return; }
    setAdim(adim + 1);
  };

  const kayitOl = () => ogrenciKaydi ? ogrenciKaydiniTamamla() : ogretmenKaydiOlustur();

  if (ogrenciKaydi && dogrulamaBekliyor) {
    return (
      <KeyboardAvoidingView
        style={styles.kapsayici}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.icerik} keyboardShouldPersistTaps="handled">
          <View style={styles.baslik}>
            <Text style={styles.emoji}>✉️</Text>
            <Text style={styles.baslikMetni}>E-posta Doğrulaması</Text>
            <Text style={styles.altBaslik}>QR eşleşmesi daha sonra yapılacak</Text>
          </View>
          <View style={styles.form}>
            <Text style={styles.soru}>E-posta adresinizi doğrulayın</Text>
            <Text style={styles.epostaMetni}>{dogrulamaEpostasi}</Text>
            <Text style={styles.dogrulamaAciklama}>
              Firebase doğrulama bağlantısı gönderdi. E-postadaki bağlantıya basın; sonra bu ekrana dönüp “E-postamı doğruladım” düğmesine dokunun. Gelen kutusunu ve spam klasörünü kontrol edin.
            </Text>
            <TouchableOpacity style={styles.buton} onPress={dogrulamayiKontrolEt} disabled={yukleniyor}>
              {yukleniyor ? <ActivityIndicator color="#fff" /> : <Text style={styles.butonMetni}>E-postamı doğruladım</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.ikincilButon} onPress={dogrulamaEpostasiniYenidenGonder} disabled={yukleniyor}>
              <Text style={styles.ikincilButonMetni}>Doğrulama e-postasını yeniden gönder</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.girisLink} onPress={girisEkraninaDon} disabled={yukleniyor}>
              <Text style={styles.girisVurgu}>Giriş ekranına dön</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.kapsayici}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.icerik} keyboardShouldPersistTaps="handled">
        <View style={styles.baslik}>
          <Text style={styles.emoji}>📚</Text>
          <Text style={styles.baslikMetni}>{ogrenciKaydi ? 'Öğrenci Kaydı' : 'Öğretmen Kaydı'}</Text>
          <Text style={styles.altBaslik}>Adım {adim} / {adimSayisi}</Text>
          <View style={styles.adimlar}>
            {Array.from({ length: adimSayisi }, (_, i) => i + 1).map(i => (
              <View key={i} style={[styles.adimNokta, adim >= i && styles.adimAktif]} />
            ))}
          </View>
        </View>

        <View style={styles.form}>
          {ogrenciKaydi && adim === 1 && (
            <>
              <Text style={styles.soru}>Adınız ve soyadınız nedir?</Text>
              <TextInput
                style={styles.girdi}
                placeholder="Adınız Soyadınız"
                value={kullaniciAdi}
                onChangeText={setKullaniciAdi}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={80}
                editable={!yukleniyor}
              />
              <View style={styles.donemBilgisi}>
                <Text style={styles.donemBaslik}>Kayıt dönemi</Text>
                <Text style={styles.donemMetni}>{ogrenciSezonEtiketi} Eğitim-Öğretim Yılı</Text>
              </View>
            </>
          )}

          {!ogrenciKaydi && adim === 1 && (
            <>
              <Text style={styles.soru}>Eğitim-öğretim sezonunu seçin:</Text>
              {SEZONLAR.map(s => (
                <TouchableOpacity
                  key={s}
                  style={[styles.secimButon, sezon === s && styles.secimAktif]}
                  onPress={() => setSezon(s)}
                >
                  <Text style={[styles.secimMetni, sezon === s && styles.secimMetniAktif]}>
                    {s} Eğitim-Öğretim Yılı
                  </Text>
                </TouchableOpacity>
              ))}
            </>
          )}

          {!ogrenciKaydi && adim === 2 && (
            <>
              <Text style={styles.soru}>Branşınızı seçin:</Text>
              <View style={styles.bransGrid}>
                {BRANSLAR.map(b => (
                  <TouchableOpacity
                    key={b}
                    style={[styles.bransButon, brans === b && styles.secimAktif]}
                    onPress={() => setBrans(b)}
                  >
                    <Text style={[styles.bransMetni, brans === b && styles.secimMetniAktif]}>
                      {b}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {!ogrenciKaydi && adim === 3 && (
            <>
              <Text style={styles.soru}>Kullanıcı adınız nedir?</Text>
              <TextInput
                style={styles.girdi}
                placeholder="Adınız Soyadınız"
                value={kullaniciAdi}
                onChangeText={setKullaniciAdi}
                autoCapitalize="words"
              />
            </>
          )}

          {ogrenciKaydi && adim === 2 && (
            <>
              <Text style={styles.soru}>{mevcutHesabiTamamla ? 'Öğrenci profilinizi tamamlayın' : 'E-posta ve parolanızı belirleyin:'}</Text>
              {mevcutHesabiTamamla ? (
                <View style={styles.epostaKilidi}>
                  <Text style={styles.etiket}>Giriş yapılan e-posta</Text>
                  <Text style={styles.epostaMetni}>{parametreEpostasi}</Text>
                  <Text style={styles.kucukAciklama}>Bu e-posta ile giriş yaptığınız için parola yeniden istenmiyor.</Text>
                </View>
              ) : (
                <>
                  <Text style={styles.etiket}>E-posta</Text>
                  <TextInput
                    style={styles.girdi}
                    placeholder="ornek@mail.com"
                    value={eposta}
                    onChangeText={setEposta}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    editable={!yukleniyor}
                  />
                  <Text style={styles.etiket}>Parola</Text>
                  <TextInput
                    style={styles.girdi}
                    placeholder="En az 6 karakter"
                    value={sifre}
                    onChangeText={setSifre}
                    secureTextEntry={false}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!yukleniyor}
                  />
                  <Text style={styles.etiket}>Parola tekrarı</Text>
                  <TextInput
                    style={styles.girdi}
                    placeholder="Parolanızı tekrar yazın"
                    value={sifreTekrar}
                    onChangeText={setSifreTekrar}
                    secureTextEntry={false}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!yukleniyor}
                  />
                  <Text style={styles.kucukAciklama}>Parolanız yazarken görünür. Profiliniz e-posta doğrulandıktan sonra oluşturulur; QR eşleşmesi daha sonra yapılır.</Text>
                </>
              )}
            </>
          )}

          {!ogrenciKaydi && adim === 4 && (
            <>
              <Text style={styles.soru}>Hesap bilgilerinizi girin:</Text>
              <Text style={styles.etiket}>E-posta</Text>
              <TextInput
                style={styles.girdi}
                placeholder="ornek@mail.com"
                value={eposta}
                onChangeText={setEposta}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.etiket}>Şifre</Text>
              <TextInput
                style={styles.girdi}
                placeholder="En az 6 karakter"
                value={sifre}
                onChangeText={setSifre}
                secureTextEntry
              />
              <Text style={styles.etiket}>Şifre Tekrar</Text>
              <TextInput
                style={styles.girdi}
                placeholder="Şifrenizi tekrar girin"
                value={sifreTekrar}
                onChangeText={setSifreTekrar}
                secureTextEntry
              />
            </>
          )}

          {adim < adimSayisi ? (
            <TouchableOpacity style={styles.buton} onPress={sonrakiAdim} disabled={yukleniyor}>
              <Text style={styles.butonMetni}>İleri →</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.buton, yukleniyor && styles.butonDevre]}
              onPress={kayitOl}
              disabled={yukleniyor}
            >
              {yukleniyor ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.butonMetni}>{mevcutHesabiTamamla ? 'Devam Et ✓' : 'Kayıt Ol ve Doğrula ✓'}</Text>
              )}
            </TouchableOpacity>
          )}

          {adim > 1 && (
            <TouchableOpacity style={styles.geriLink} onPress={() => setAdim(adim - 1)} disabled={yukleniyor}>
              <Text style={styles.geriMetni}>← Geri</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.girisLink}
            onPress={() => navigation.navigate('Giris')}
            disabled={yukleniyor}
          >
            <Text style={styles.girisMetni}>
              Zaten hesabınız var mı? <Text style={styles.girisVurgu}>Giriş Yapın</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  kapsayici: { flex: 1, backgroundColor: '#F1F8E9' },
  icerik: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  baslik: { alignItems: 'center', marginBottom: 24 },
  emoji: { fontSize: 48, marginBottom: 8 },
  baslikMetni: { fontSize: 26, fontWeight: 'bold', color: '#1B5E20', marginBottom: 4 },
  altBaslik: { fontSize: 14, color: '#558B2F', marginBottom: 8 },
  adimlar: { flexDirection: 'row', gap: 8 },
  adimNokta: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#C8E6C9' },
  adimAktif: { backgroundColor: '#2E7D32' },
  form: { backgroundColor: '#fff', borderRadius: 16, padding: 24, elevation: 3, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8 },
  soru: { fontSize: 16, fontWeight: '600', color: '#1B5E20', marginBottom: 16 },
  secimButon: { borderWidth: 1, borderColor: '#C8E6C9', borderRadius: 10, padding: 14, marginBottom: 10 },
  secimAktif: { backgroundColor: '#2E7D32', borderColor: '#2E7D32' },
  secimMetni: { fontSize: 15, color: '#333', textAlign: 'center' },
  secimMetniAktif: { color: '#fff', fontWeight: 'bold' },
  bransGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bransButon: { borderWidth: 1, borderColor: '#C8E6C8', borderRadius: 8, padding: 10, marginBottom: 4 },
  bransMetni: { fontSize: 13, color: '#333' },
  etiket: { fontSize: 14, fontWeight: '600', color: '#2E7D32', marginBottom: 6, marginTop: 12 },
  girdi: { borderWidth: 1, borderColor: '#C8E6C8', borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: '#F9FBE7' },
  donemBilgisi: { marginTop: 16, padding: 12, borderRadius: 10, backgroundColor: '#E8F5E9', borderWidth: 1, borderColor: '#C8E6C8' },
  donemBaslik: { fontSize: 12, color: '#558B2F', fontWeight: '600' },
  donemMetni: { marginTop: 4, fontSize: 15, color: '#1B5E20', fontWeight: '700' },
  epostaKilidi: { marginTop: 4, padding: 12, borderRadius: 10, backgroundColor: '#F9FBE7', borderWidth: 1, borderColor: '#C8E6C8' },
  epostaMetni: { fontSize: 16, color: '#1B5E20', fontWeight: '600' },
  kucukAciklama: { marginTop: 8, fontSize: 12, color: '#607D8B', lineHeight: 18 },
  dogrulamaAciklama: { marginTop: 14, fontSize: 14, color: '#455A64', lineHeight: 21 },
  buton: { backgroundColor: '#2E7D32', borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 24 },
  butonDevre: { backgroundColor: '#81C784' },
  butonMetni: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  ikincilButon: { borderWidth: 1, borderColor: '#2E7D32', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 12 },
  ikincilButonMetni: { color: '#2E7D32', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  geriLink: { marginTop: 12, alignItems: 'center' },
  geriMetni: { color: '#2E7D32', fontSize: 14 },
  girisLink: { marginTop: 16, alignItems: 'center' },
  girisMetni: { fontSize: 14, color: '#555' },
  girisVurgu: { color: '#2E7D32', fontWeight: 'bold' },
});
