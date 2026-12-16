import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { EmailAuthProvider, reauthenticateWithCredential, signOut, updateProfile } from 'firebase/auth';
import { doc, getDocFromServer, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { closeOwnAccount } from '../services/sparkAccountLifecycle';

export default function ProfilEkrani({ navigation }) {
  const insets=useSafeAreaInsets();
  const [ad,setAd]=useState(''),[soyad,setSoyad]=useState('');
  const [kapatmaSifresi,setKapatmaSifresi]=useState('');
  const [rol,setRol]=useState(''),[durum,setDurum]=useState('aktif'),[loading,setLoading]=useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);

      const loadProfile = async () => {
        try {
          const u = auth.currentUser;
          if (!u) return;

          const snap = await getDocFromServer(doc(db, 'kullanicilar', u.uid));
          if (!active || !snap.exists()) return;

          const p = snap.data();
          const parts = String(p.kullaniciAdi || u.displayName || '').trim().split(/\s+/);
          setAd(p.ad || parts.shift() || '');
          setSoyad(p.soyad || parts.join(' '));
          setRol(p.rol || '');
          setDurum(p.hesapDurumu || 'aktif');
        } catch (e) {
          if (active) Alert.alert('Profil yüklenemedi', e.message || 'Daha sonra tekrar deneyin.');
        } finally {
          if (active) setLoading(false);
        }
      };

      loadProfile();
      return () => {
        active = false;
      };
    }, [])
  );
  const kaydet=async()=>{const u=auth.currentUser;const normalizedAd=String(ad).normalize('NFKC').trim().replace(/\s+/g,' ');const normalizedSoyad=String(soyad).normalize('NFKC').trim().replace(/\s+/g,' ');if(!u)return Alert.alert('Oturum gerekli','Profilinizi güncellemek için yeniden giriş yapın.');if(normalizedAd.length<1||normalizedSoyad.length<1)return Alert.alert('Eksik bilgi','Ad ve soyad alanlarını doldurun.');const displayName=(normalizedAd+' '+normalizedSoyad).trim();if(displayName.length>80)return Alert.alert('Ad ve soyad çok uzun','Ad ve soyadın toplamı 80 karakteri geçemez.');setLoading(true);try{await updateDoc(doc(db,'kullanicilar',u.uid),{ad:normalizedAd,soyad:normalizedSoyad,kullaniciAdi:displayName});setAd(normalizedAd);setSoyad(normalizedSoyad);try{await updateProfile(u,{displayName});}catch(syncError){Alert.alert('Profil kaydedildi','Ad ve soyadınız kaydedildi. Giriş profil adının eşitlenmesi tamamlanamadı; bu durum kayıtlı bilgilerinizi etkilemez.');return;}Alert.alert('Kaydedildi','Ad ve soyadınız güncellendi.');}catch(e){Alert.alert('Hata',e.message||'Profil güncellenemedi.')}finally{setLoading(false)}};


  const kapat=()=>Alert.alert('Hesabı kapat','Hesabınız kapatılacak ve normal erişiminiz durdurulacak. Öğretmen/öğrenci geçmiş kayıtları hemen silinmeyecek; doğrulama yaparak yeniden etkinleştirebilirsiniz.',[{text:'Vazgeç',style:'cancel'},{text:'Hesabı kapat',style:'destructive',onPress:async()=>{setLoading(true);try{const u=auth.currentUser;if(!u?.email||!kapatmaSifresi)throw new Error('Hesabı kapatmak için mevcut şifrenizi girin.');await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,kapatmaSifresi));await closeOwnAccount(u);await signOut(auth);navigation.reset({index:0,routes:[{name:'Giris'}]});}catch(e){Alert.alert('Kapatılamadı',e.message||'İşlem başarısız.')}finally{setLoading(false)}}}]);
  if(durum==='kapali')return <View style={s.wrap}><Text style={s.title}>Hesap kapalı</Text><Text style={s.info}>Hesabınız ve geçmiş kayıtlarınız saklama politikası kapsamında korunuyor. Yeniden etkinleştirmek için giriş ekranından doğrulanmış e-postanızla giriş yapın.</Text></View>;
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}><ScrollView style={s.wrap} contentContainerStyle={[s.content,{paddingBottom:insets.bottom+32}]} keyboardShouldPersistTaps="handled">
    <View style={s.card}><Text style={s.title}>Güvenlik</Text><Text style={s.note}>Mevcut şifre değiştirme ekranı korunmuştur.</Text><TouchableOpacity style={s.button} onPress={()=>navigation.navigate('SifreDegistir')}><Text style={s.buttonText}>Şifre Değiştir</Text></TouchableOpacity></View>
    <View style={s.card}><Text style={s.title}>Profil Bilgileri</Text><Text style={s.label}>Ad</Text><TextInput style={s.input} value={ad} onChangeText={setAd} maxLength={60}/><Text style={s.label}>Soyad</Text><TextInput style={s.input} value={soyad} onChangeText={setSoyad} maxLength={60}/><Text style={s.note}>Aynı ad ve soyadı kullanan başka kişiler olabilir; benzersizlik aranmaz.</Text><TouchableOpacity style={s.button} onPress={kaydet} disabled={loading}><Text style={s.buttonText}>Ad ve Soyadı Kaydet</Text></TouchableOpacity></View>
    <View style={s.card}><Text style={s.title}>E-posta Değişikliği</Text><Text style={s.note}>Spark uyumluluğu ve eski e-posta alias kayıtlarının korunması için e-posta değiştirme işlemi geçici olarak kapalıdır. Mevcut hesabınız ve e-posta adresiniz korunur. Güvenli değişiklik akışı tamamlandığında yeniden açılacaktır.</Text></View>
    <View style={s.card}><Text style={s.title}>Hesap Türü Düzeltme</Text><Text style={s.note}>Mevcut hesap türünüz: {rol==='ogretmen'?'Öğretmen':'Öğrenci'}. Yanlış hesap türü seçildiyse rol değişikliği, bağlı okul/sınıf/öğrenci ve öğretmen-öğrenci geçmişi kontrol edilmeden yapılamaz. Spark planında bu yetkili kontrol güvenli biçimde uygulama içine taşınana kadar rol değişikliği geçici olarak kapalıdır. Mevcut rolünüz ve kayıtlarınız korunur.</Text></View>
    <View style={s.card}><Text style={s.title}>Hesabı Kapat</Text><Text style={s.note}>Hesabınızın normal erişimi kapatılır. İlgili öğrenci geçmişi ve bağlantılar hemen silinmez. Yeniden etkinleştirme mümkündür.</Text><Text style={s.label}>Mevcut şifrenizle doğrulayın</Text><TextInput style={s.input} value={kapatmaSifresi} onChangeText={setKapatmaSifresi} secureTextEntry placeholder="Mevcut şifreniz"/><TouchableOpacity style={s.danger} onPress={kapat} disabled={loading}><Text style={s.buttonText}>Hesabımı Kapat</Text></TouchableOpacity></View>
    {loading&&<ActivityIndicator color="#2E7D32"/>}
  </ScrollView></KeyboardAvoidingView>;
}
const s=StyleSheet.create({wrap:{flex:1,backgroundColor:'#F1F8E9'},content:{padding:16,paddingBottom:32},card:{backgroundColor:'#fff',borderRadius:14,padding:16,marginBottom:14,elevation:2},title:{fontSize:18,fontWeight:'bold',color:'#1B5E20',marginBottom:8},info:{fontSize:14,color:'#455A64',lineHeight:22},label:{fontSize:13,fontWeight:'700',color:'#2E7D32',marginTop:12,marginBottom:5},input:{borderWidth:1,borderColor:'#C8E6C9',borderRadius:9,padding:11,fontSize:15,backgroundColor:'#FAFFF7'},note:{fontSize:12,color:'#667766',lineHeight:18,marginTop:6},button:{backgroundColor:'#2E7D32',borderRadius:9,padding:13,alignItems:'center',marginTop:14},buttonText:{color:'#fff',fontWeight:'bold'},row:{flexDirection:'row',gap:8,marginTop:12},choice:{flex:1,padding:12,borderWidth:1,borderColor:'#C8E6C9',borderRadius:8,alignItems:'center'},choiceOn:{backgroundColor:'#E8F5E9',borderColor:'#2E7D32'},multi:{minHeight:85,textAlignVertical:'top',marginTop:10},danger:{backgroundColor:'#B71C1C',borderRadius:9,padding:13,alignItems:'center',marginTop:12}});
