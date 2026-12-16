import React,{useState,useEffect}from'react';
import {View,Text,TextInput,TouchableOpacity,StyleSheet,ScrollView,Alert,Modal,KeyboardAvoidingView,Platform}from'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {collection,addDoc,getDocs,updateDoc,deleteDoc,doc,query,where,deleteField,writeBatch}from'firebase/firestore';
import {auth,db}from'../firebaseConfig';
import {bugun,displayDate,oturumIdOlustur}from'../utils/oturum';
import {donemYiliBugun,donemUygun,donemDuzenlemeyeAcik}from'../utils/donem';
import { syncNewHomeworkNotifications, cancelHomeworkNotifications } from '../services/sparkStudentAccounts';
const renk={yapildi:'#2E7D32',yapilmadi:'#C62828',gec:'#F57F17',bekliyor:'#1565C0'},ikon={yapildi:'✅',yapilmadi:'❌',gec:'⏰',bekliyor:'📋'};
const sayfaAdedi=k=>Math.max(0,(parseInt(k?.bitisSayfa,10)||0)-(parseInt(k?.baslangicSayfa,10)||0)+1);
const odevKontrolEdildiMi=o=>{const ids=o.hedefOgrenciIds||[];if(!ids.length)return false;return ids.every(id=>['yapildi','yapilmadi','gec'].includes((o.ogrenciDurumlari||{})[id]))};const odevBekliyorMu=o=>!odevKontrolEdildiMi(o);const teslimTarihiGectiMi=o=>!!o?.teslimTarihi&&o.teslimTarihi<bugun();
function CalendarPicker({visible,value,onClose,onSelect}){const[d,setD]=useState(value?new Date(value+'T12:00:00'):new Date());useEffect(()=>{if(visible)setD(value?new Date(value+'T12:00:00'):new Date())},[visible,value]);const y=d.getFullYear(),m=d.getMonth(),ilk=(new Date(y,m,1).getDay()+6)%7,g=new Date(y,m+1,0).getDate(),ay=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];return <Modal visible={visible} transparent><View style={s.bg}><View style={s.cal}><View style={s.head}><TouchableOpacity onPress={()=>setD(new Date(y,m-1,1))}><Text style={s.arrow}>‹</Text></TouchableOpacity><Text style={s.calTitle}>{ay[m]} {y}</Text><TouchableOpacity onPress={()=>setD(new Date(y,m+1,1))}><Text style={s.arrow}>›</Text></TouchableOpacity></View><View style={s.week}>{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map(x=><Text key={x} style={s.weekT}>{x}</Text>)}</View><View style={s.grid}>{Array.from({length:ilk+g},(_,i)=>{if(i<ilk)return <View key={i} style={s.day}/>;const n=i-ilk+1,dt=`${y}-${String(m+1).padStart(2,'0')}-${String(n).padStart(2,'0')}`;return <TouchableOpacity key={i} style={s.day} onPress={()=>{onSelect(dt);onClose()}}><Text style={[s.dayT,value===dt&&s.daySel]}>{n}</Text></TouchableOpacity>})}</View><TouchableOpacity onPress={onClose} style={s.cancel}><Text>Kapat</Text></TouchableOpacity></View></View></Modal>}
export default function OdevEkrani({route}){
 const insets=useSafeAreaInsets();
 const donemYili=Number(route?.params?.donemYili||donemYiliBugun());
 const ders=route?.params?.ders||null,tarih=route?.params?.oturumTarihi||bugun(),oturumId=route?.params?.oturumId||(ders?oturumIdOlustur(ders.id,tarih):null),uid=auth.currentUser?.uid;const bireyselHedefOgrenciIds=Array.isArray(route?.params?.bireyselHedefOgrenciIds)?route.params.bireyselHedefOgrenciIds:[];
 const[siniflar,setSiniflar]=useState([]),[acikOkulId,setAcikOkulId]=useState(null),[kitaplar,setKitaplar]=useState([]),[secili,setSecili]=useState(ders?{id:ders.sinifId,ad:ders.sinifAd,okulAd:ders.okulAd}:null),[ogr,setOgr]=useState([]),[odev,setOdev]=useState([]),[konular,setKonular]=useState([]),[kutuphaneKitaplari,setKutuphaneKitaplari]=useState([]),[kutuphaneKonulari,setKutuphaneKonulari]=useState([]),[modal,setModal]=useState(!!ders),[edit,setEdit]=useState(null),[aciklama,setAciklama]=useState(''),[teslim,setTeslim]=useState(''),[hedef,setHedef]=useState(bireyselHedefOgrenciIds.length?'bireysel':'sinif'),[ids,setIds]=useState(bireyselHedefOgrenciIds),[cal,setCal]=useState(false),[durum,setDurum]=useState(null),[sonTeslim,setSonTeslim]=useState({}),[seciliKonu,setSeciliKonu]=useState(null),[kitapSecili,setKitapSecili]=useState(null),[odevSekmesi,setOdevSekmesi]=useState('bekleyen');
 useEffect(()=>{(async()=>{try{const x=await getDocs(query(collection(db,'siniflar'),where('uid','==',uid)));const sl=x.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili)&&!x.ozelTur&&!x.arsivlendi);setSiniflar(sl);const o=await getDocs(query(collection(db,'odevler'),where('uid','==',uid)));const all=o.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili));const map={};sl.forEach(s=>{const adaylar=all.filter(v=>v.sinifId===s.id&&odevBekliyorMu(v)).sort((a,b)=>new Date(b.olusturulma||b.tarih||0)-new Date(a.olusturulma||a.tarih||0));if(adaylar[0])map[s.id]={aciklama:adaylar[0].aciklama,teslimTarihi:adaylar[0].teslimTarihi}});setSonTeslim(map)}catch(e){}})()},[uid,donemYili]);
 const yukle=async x=>{setSecili(x);setOdevSekmesi('bekleyen');try{const[a,b,c,d,e,f]=await Promise.all([getDocs(query(collection(db,'odevler'),where('sinifId','==',x.id),where('uid','==',uid))),getDocs(query(collection(db,'ogrenciler'),where('sinifId','==',x.id),where('uid','==',uid))),getDocs(query(collection(db,'konular'),where('sinifId','==',x.id),where('uid','==',uid))),getDocs(query(collection(db,'kitaplar'),where('sinifId','==',x.id),where('uid','==',uid))),getDocs(query(collection(db,'kitapKutuphanesi'),where('uid','==',uid))),getDocs(query(collection(db,'kitapKutuphanesiKonulari'),where('uid','==',uid)))]);setOdev(a.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili)).sort((a,b)=>(b.olusturulma||'').localeCompare(a.olusturulma||'')));setOgr(b.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili)).sort((a,b)=>(a.adSoyad||'').localeCompare(b.adSoyad||'')));setKonular(c.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili)).sort((a,b)=>(a.olusturulma||'').localeCompare(b.olusturulma||'')));setKitaplar(d.docs.map(d=>({id:d.id,...d.data()})).filter(x=>donemUygun(x,donemYili)));setKutuphaneKitaplari(e.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.ad||'').localeCompare(b.ad||'','tr')));setKutuphaneKonulari(f.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.baslangicSayfa||0)-(b.baslangicSayfa||0)))}catch(e){Alert.alert('Hata','Ödevler yüklenemedi.')}};
 useEffect(()=>{if(secili)yukle(secili)},[secili?.id]);
 useEffect(()=>{if(ders&&bireyselHedefOgrenciIds.length){setSecili(current=>current?.id===ders.sinifId?current:{id:ders.sinifId,ad:ders.sinifAd,okulAd:ders.okulAd});setHedef('bireysel');setIds(bireyselHedefOgrenciIds);setModal(true)}},[route?.params?.oturumId]);
 const temiz=()=>{setAciklama('');setTeslim('');setHedef('sinif');setIds([]);setEdit(null);setSeciliKonu(null);setKitapSecili(null);setModal(false)};
 const ac=()=>{temiz();setModal(true)};
 const toggle=id=>setIds(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
 const konuZatenOdev=(k,studentId)=>odev.some(o=>(o.konuId===k.id||o.konuEslestirmeleri?.[studentId]===k.id||(k.kitapKutuphanesiKonuId&&o.kitapKutuphanesiKonuId===k.kitapKutuphanesiKonuId))&&(((o.hedef==='sinif'||o.hedef==='tumSinif'||o.tumSinif===true)&&o.sinifId===secili?.id)||(o.hedefOgrenciIds||[]).includes(studentId)));
 const ogrenciKonulari=o=>kitaplar.filter(k=>k.ogrenciId===o.id).flatMap(kitap=>konular.filter(k=>k.kitapId===kitap.id&&!konuZatenOdev(k,o.id)).sort((a,b)=>(parseInt(a.baslangicSayfa,10)||0)-(parseInt(b.baslangicSayfa,10)||0)).slice(0,2));
 const konuSec=(o,k)=>{setSeciliKonu(k);setKitapSecili(kitaplar.find(x=>x.id===k.kitapId)||null);setEdit(null);setAciklama(`${k.kitapAd||'Kitap'} - ${k.ad}`);setTeslim(bugun());setHedef('bireysel');setIds([o.id]);setModal(true)};
 const kaydet=async()=>{
  if(!donemDuzenlemeyeAcik(donemYili))return Alert.alert('Geçmiş dönem','Dönem sona erdiği için ödev kayıtları yalnızca görüntülenebilir.');
  if(!secili||!aciklama.trim()||!teslim)return Alert.alert('Eksik bilgi','Ödev açıklaması ve teslim tarihi zorunludur.');
  const hedefler=hedef==='sinif'?ogr:ogr.filter(x=>ids.includes(x.id));
  if(!hedefler.length)return Alert.alert('Eksik bilgi','En az bir öğrenci seçin.');
  try{
    const now=new Date().toISOString();
    let konuAlan=kitapSecili?(hedef==='sinif'?{kitapId:kitapSecili.id,kitapAd:kitapSecili.ad,kitapKutuphanesiId:kitapSecili.id}:{kitapId:kitapSecili.id,kitapAd:kitapSecili.ad}):{};
    if(seciliKonu){
      const kaynakKitapId=hedef==='sinif'?seciliKonu.kitapId:kitapSecili?.kitapKutuphanesiId;
      const kaynakKonuId=hedef==='sinif'?seciliKonu.id:seciliKonu.kitapKutuphanesiKonuId;
      if(kaynakKitapId&&kaynakKonuId){
        const eslestirmeler={},eksik=[];
        hedefler.forEach(student=>{
          const assignedBook=kitaplar.find(k=>k.ogrenciId===student.id&&k.kitapKutuphanesiId===kaynakKitapId);
          const assignedTopic=assignedBook&&konular.find(k=>k.kitapId===assignedBook.id&&k.kitapKutuphanesiKonuId===kaynakKonuId);
          if(assignedTopic)eslestirmeler[student.id]=assignedTopic.id;else eksik.push(student.adSoyad||'Öğrenci');
        });
        if(eksik.length)return Alert.alert('Kitap ataması eksik','Seçilen konu şu öğrencilere atanmış değil: '+eksik.join(', ')+'. Önce ortak kütüphanedeki kitabı bu öğrencilere atayın.');
        konuAlan={kitapId:kaynakKitapId,kitapAd:seciliKonu.kitapAd,kitapKutuphanesiId:kaynakKitapId,kitapKutuphanesiKonuId:kaynakKonuId,konuEslestirmeleri:eslestirmeler,konuId:hedefler.length===1?eslestirmeler[hedefler[0].id]:null,konuAd:seciliKonu.ad,baslangicSayfa:seciliKonu.baslangicSayfa,bitisSayfa:seciliKonu.bitisSayfa,sayfaAdedi:sayfaAdedi(seciliKonu)};
      }else{
        if(hedefler.length>1)return Alert.alert('Çoklu öğrenci ataması','Bu eski kitap kaydında ortak kütüphane eşleştirmesi bulunmuyor. Bu konuyu aynı anda yalnızca bir öğrenciye atayabilirsiniz.');
        konuAlan={konuId:seciliKonu.id,kitapId:seciliKonu.kitapId,kitapAd:seciliKonu.kitapAd,konuAd:seciliKonu.ad,baslangicSayfa:seciliKonu.baslangicSayfa,bitisSayfa:seciliKonu.bitisSayfa,sayfaAdedi:sayfaAdedi(seciliKonu)};
      }
    }
    if(seciliKonu){
      const kaynakKonuId=konuAlan.kitapKutuphanesiKonuId||seciliKonu.kitapKutuphanesiKonuId||(hedef==='sinif'?seciliKonu.id:null);
      const tekrar=hedefler.filter(student=>{
        const assignedTopicId=konuAlan.konuEslestirmeleri?.[student.id]||(hedef==='bireysel'?seciliKonu.id:null);
        return odev.some(existing=>existing.id!==edit?.id
          && ((assignedTopicId&&(existing.konuId===assignedTopicId||existing.konuEslestirmeleri?.[student.id]===assignedTopicId))
            || (kaynakKonuId&&existing.kitapKutuphanesiKonuId===kaynakKonuId))
          && (((existing.hedef==='sinif'||existing.hedef==='tumSinif'||existing.tumSinif===true)&&existing.sinifId===secili.id)
            || (existing.hedefOgrenciIds||[]).includes(student.id)));
      });
      if(tekrar.length)return Alert.alert('Konu için ödev zaten var','Bu konu şu öğrenciler için daha önce ödev olarak verilmiş: '+tekrar.map(x=>x.adSoyad||'Öğrenci').join(', ')+'. Önce mevcut ödevi düzenleyin.');
    }
    const targetIds=hedefler.map(x=>x.id);
    const homeworkData={
      aciklama:aciklama.trim(),
      teslimTarihi:teslim,
      hedef,
      sinifId:secili.id,
      sinifAd:secili.ad,
      okulId:secili.okulId||ders?.okulId||'',
      okulAd:secili.okulAd||ders?.okulAd||'',
      hedefOgrenciIds:targetIds,
      hedefOgrenciAdlari:hedefler.map(x=>x.adSoyad),
      dersId:ders?.id||null,
      oturumId:oturumId||null,
      tarih,
      gun:ders?.gun||'',
      baslangicSaat:ders?.baslangicSaat||'',
      bitisSaat:ders?.bitisSaat||'',
      uid,
      donemYili,
      ...konuAlan,
    };
    let homeworkId;
    const previousTargetIds=edit?.hedefOgrenciIds||[];
    if(edit){
      const updateData={...homeworkData};
      ['konuId','kitapId','kitapAd','kitapKutuphanesiId','kitapKutuphanesiKonuId','konuEslestirmeleri','konuAd','baslangicSayfa','bitisSayfa','sayfaAdedi'].forEach(key=>{
        if(!Object.prototype.hasOwnProperty.call(konuAlan,key))updateData[key]=deleteField();
      });
      const durumlar={...(edit.ogrenciDurumlari||{})},gecmis={...(edit.durumGecmisi||{})};
      hedefler.forEach(student=>{
        if(!durumlar[student.id])durumlar[student.id]='bekliyor';
        if(!gecmis[student.id])gecmis[student.id]=[{durum:'bekliyor',tarih:now,tarihGosterim:displayDate(tarih)}];
      });
      updateData.ogrenciDurumlari=durumlar;
      updateData.durumGecmisi=gecmis;
      await updateDoc(doc(db,'odevler',edit.id),updateData);
      homeworkId=edit.id;
    }else{
      const durumlar={},gecmis={};
      hedefler.forEach(x=>{durumlar[x.id]='bekliyor';gecmis[x.id]=[{durum:'bekliyor',tarih:now,tarihGosterim:displayDate(tarih)}]});
      const created=await addDoc(collection(db,'odevler'),{
        ...homeworkData,
        ogrenciDurumlari:durumlar,
        durumGecmisi:gecmis,
        olusturulma:now,
      });
      homeworkId=created.id;
    }
    await syncNewHomeworkNotifications(homeworkId,{...homeworkData,hedefOgrenciIds:targetIds},previousTargetIds);
    temiz();
    yukle(secili);
  }catch(e){
    Alert.alert('Hata','Ödev kaydedilemedi. '+(e?.message||''));
  }
 };
 const durumGuncelle=async(o,id,d)=>{
  if(!donemDuzenlemeyeAcik(donemYili))return Alert.alert('Geçmiş dönem','Dönem sona erdiği için ödev durumları değiştirilemez.');
  if(d==='yapildi'&&teslimTarihiGectiMi(o)){Alert.alert('Teslim tarihi geçti','Bu ödev artık Yapıldı olarak işaretlenemez. Geç getirdi veya Yapılmadı seçebilirsiniz.');return;}
  const oncekiDurum=(o.ogrenciDurumlari||{})[id]||'bekliyor';
  if(oncekiDurum===d){setDurum(null);return;}
  let durumKaydedildi=false;
  try{
    const bildirimAnahtari=String(Date.now());
    const tarih=new Date(Number(bildirimAnahtari)).toISOString();
    const durumlar={...(o.ogrenciDurumlari||{})},gecmis={...(o.durumGecmisi||{})};
    durumlar[id]=d;
    gecmis[id]=[...(gecmis[id]||[]),{durum:d,tarih,tarihGosterim:displayDate(bugun())}];
    const linkSnap=await getDocs(query(collection(db,'ogretmenOgrenciBaglantilari'),where('ogretmenUid','==',uid)));
    const links=linkSnap.docs.map(x=>({id:x.id,...x.data()})).filter(link=>
      link.durum==='active'&&link.ogrenciKayitId===id&&link.sinifId===o.sinifId
      &&link.donemYili===o.donemYili&&link.izinler?.odevler===true
      &&(o.hedefOgrenciIds||[]).includes(id));
    await updateDoc(doc(db,'odevler',o.id),{ogrenciDurumlari:durumlar,durumGecmisi:gecmis,durum:d});
    durumKaydedildi=true;
    if(links.length){
      const notificationBatch=writeBatch(db);
      links.forEach(link=>{
        const notificationId=`${o.id}__${link.ogrenciUid}__${bildirimAnahtari}`;
        notificationBatch.set(doc(db,'ogrenciOdevDurumBildirimleri',notificationId),{
          uid,ogretmenUid:uid,ogrenciUid:link.ogrenciUid,ogrenciKayitId:id,
          baglantiId:link.id,odevId:o.id,sinifId:o.sinifId,donemYili:o.donemYili,
          odevAciklama:o.aciklama||'Ödev',oncekiDurum,yeniDurum:d,
          bildirimAnahtari,bildirimTarihi:tarih,okundu:false,
        });
      });
      await notificationBatch.commit();
    }
    setDurum(null);yukle(secili);
  }catch(e){
    if(durumKaydedildi){setDurum(null);yukle(secili);Alert.alert('Ödev durumu güncellendi','Ödev durumu kaydedildi ancak öğrenci bildirimi oluşturulamadı. Ödev kaydı korunuyor; bağlantıyı kontrol edip yeniden deneyebilirsiniz. '+(e?.message||''));}
    else Alert.alert('Hata','Ödev durumu güncellenemedi. '+(e?.message||''));
  }
 };
 const okulGruplari=()=>{const m={};siniflar.forEach(x=>{const k=x.okulId||x.okulAd||'okulsuz';if(!m[k])m[k]={okulId:x.okulId,okulAd:x.okulAd||'Okul belirtilmemiş',siniflar:[]};m[k].siniflar.push(x)});return Object.values(m).sort((a,b)=>String(a.okulAd).localeCompare(String(b.okulAd),'tr'))};const uygunKitaplar=hedef==='bireysel'?kitaplar.filter(k=>ids.includes(k.ogrenciId)):kutuphaneKitaplari;const odevSil=async o=>{if(!donemDuzenlemeyeAcik(donemYili))return Alert.alert('Geçmiş dönem','Dönem sona erdiği için ödev kayıtları silinemez.');Alert.alert('Ödevi Sil','Bu ödevi silmek istediğinize emin misiniz?', [{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:async()=>{try{await deleteDoc(doc(db,'odevler',o.id));try{await cancelHomeworkNotifications(o.id)}catch(e){Alert.alert('Ödev silindi','Öğrenci bildirimleri iptal edilemedi. Bağlantıyı kontrol edip tekrar deneyin.')}yukle(secili)}catch(e){Alert.alert('Hata','Ödev silinemedi.')}}}]);};
 const duzenle=o=>{
  setEdit(o);
  const sinifHedef=o.hedef==='sinif'||o.hedef==='tumSinif'||o.tumSinif===true;
  const ilkOgrenciId=(o.hedefOgrenciIds||[])[0];
  const eslesmisKonuId=o.konuEslestirmeleri?.[ilkOgrenciId]||o.konuId;
  const ogrenciKonu=eslesmisKonuId?konular.find(k=>k.id===eslesmisKonuId):null;
  const secilecekKitap=sinifHedef
    ?(kutuphaneKitaplari.find(k=>k.id===(o.kitapKutuphanesiId||o.kitapId))||{id:o.kitapKutuphanesiId||o.kitapId,ad:o.kitapAd})
    :kitaplar.find(k=>k.id===(ogrenciKonu?.kitapId||o.kitapId)||(!!o.kitapKutuphanesiId&&k.ogrenciId===ilkOgrenciId&&k.kitapKutuphanesiId===o.kitapKutuphanesiId))
      ||(o.kitapId?{id:o.kitapId,ad:o.kitapAd}:null);
  setKitapSecili(secilecekKitap||null);
  const kaynakKonu=sinifHedef
    ?(o.kitapKutuphanesiKonuId?kutuphaneKonulari.find(k=>k.id===o.kitapKutuphanesiKonuId)||{id:o.kitapKutuphanesiKonuId,kitapId:o.kitapKutuphanesiId,kitapAd:o.kitapAd,ad:o.konuAd,baslangicSayfa:o.baslangicSayfa,bitisSayfa:o.bitisSayfa}:null)
    :ogrenciKonu;
  setSeciliKonu(kaynakKonu||null);
  setAciklama(o.aciklama||'');
  setTeslim(o.teslimTarihi||'');
  setHedef(o.hedef||'sinif');
  setIds(o.hedefOgrenciIds||[]);
  setModal(true);
 };
 return <SafeAreaView edges={['bottom','left','right']} style={s.wrap}>{!ders&&<><Text style={s.label}>Okul Seçin</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.schoolTabs}>{okulGruplari().map(g=><TouchableOpacity key={g.okulId||g.okulAd} style={[s.schoolTab,acikOkulId===(g.okulId||g.okulAd)&&s.active]} onPress={()=>setAcikOkulId(g.okulId||g.okulAd)}><Text style={acikOkulId===(g.okulId||g.okulAd)?s.activeT:s.schoolTabT}>🏫 {g.okulAd}</Text></TouchableOpacity>)}</ScrollView>{acikOkulId&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>{(okulGruplari().find(g=>(g.okulId||g.okulAd)===acikOkulId)?.siniflar||[]).map(x=><TouchableOpacity key={x.id} style={[s.chipFixed,secili?.id===x.id&&s.active]} onPress={()=>yukle(x)}><Text style={secili?.id===x.id?s.activeT:s.chipT}>{x.ad}</Text><Text style={secili?.id===x.id?s.activeSub:s.school}>{x.okulAd||'Okul belirtilmemiş'}</Text>{sonTeslim[x.id]?<Text style={secili?.id===x.id?s.activeSub:s.due}>{sonTeslim[x.id].aciklama}{sonTeslim[x.id].teslimTarihi?' • Teslim: '+displayDate(sonTeslim[x.id].teslimTarihi):''}</Text>:null}</TouchableOpacity>)}</ScrollView>}</>}{secili&&<TouchableOpacity style={s.add} onPress={ac}><Text style={s.addT}>📋 Ödev Ekle</Text></TouchableOpacity>}{secili&&<View style={s.two}><TouchableOpacity style={[s.choice,odevSekmesi==='bekleyen'&&s.active]} onPress={()=>setOdevSekmesi('bekleyen')}><Text style={odevSekmesi==='bekleyen'?s.activeT:{}}>Kontrol Edilmeyenler</Text></TouchableOpacity><TouchableOpacity style={[s.choice,odevSekmesi==='kontrolEdilen'&&s.active]} onPress={()=>setOdevSekmesi('kontrolEdilen')}><Text style={odevSekmesi==='kontrolEdilen'?s.activeT:{}}>Kontrol Edilenler</Text></TouchableOpacity></View>}<ScrollView contentContainerStyle={{padding:12,paddingBottom:Math.max(110,insets.bottom+60)}}>{odev.filter(o=>odevKontrolEdildiMi(o)===(odevSekmesi==='kontrolEdilen')).map(o=><View key={o.id} style={s.card}><TouchableOpacity onPress={()=>duzenle(o)}><Text style={s.title}>{o.aciklama}</Text>{o.kitapAd?<Text style={s.topicMeta}>📖 {o.kitapAd}{o.baslangicSayfa||o.bitisSayfa?` • Sayfa ${o.baslangicSayfa}-${o.bitisSayfa}`:''}</Text>:null}<Text style={s.meta}>📅 Teslim: {displayDate(o.teslimTarihi)} · {o.hedef==='bireysel'?'👤 Bireysel':'👥 Tüm sınıf'}</Text></TouchableOpacity><View style={s.stats}>{(o.hedefOgrenciIds||[]).map(id=>{const x=ogr.find(z=>z.id===id),d=o.ogrenciDurumlari?.[id]||'bekliyor';return <TouchableOpacity key={id} style={s.studentRow} onPress={()=>setDurum({o,id,name:x?.adSoyad||'Öğrenci'})}><View style={s.statusCell}><Text style={s.statusName}>{x?.adSoyad||'Öğrenci'}</Text></View><View style={s.statusCell}><Text style={[s.statusValue,{color:renk[d],fontWeight:'bold'}]}>{ikon[d]} {d==='yapildi'?'Yaptı':d==='yapilmadi'?'Yapmadı':d==='gec'?'Geç getirdi':'Bekliyor'}</Text></View></TouchableOpacity>})}</View><TouchableOpacity style={s.deleteBtn} onPress={()=>odevSil(o)}><Text style={s.deleteBtnT}>🗑️ Ödevi Sil</Text></TouchableOpacity></View>)}</ScrollView>
 {secili&&<View style={s.nextBox}><Text style={s.nextTitle}>📚 Sıradaki 2 konu — öğrencinin karşısından tıklayarak ödev ver</Text><ScrollView horizontal showsHorizontalScrollIndicator={false}>{ogr.map(o=>{const kk=ogrenciKonulari(o);if(!kk.length)return null;return <View key={o.id} style={s.nextStudent}><Text style={s.nextName}>{o.adSoyad}</Text>{kk.map(k=><TouchableOpacity key={k.id} style={s.nextTopic} onPress={()=>konuSec(o,k)}><Text style={s.nextTopicText}>☐ {k.kitapAd||'Kitap'} • {k.ad}</Text><Text style={s.nextPage}>{k.baslangicSayfa||k.bitisSayfa?`Sayfa ${k.baslangicSayfa}-${k.bitisSayfa} (${sayfaAdedi(k)} sayfa)`:''}</Text></TouchableOpacity>)}</View>})}</ScrollView></View>}
 <Modal visible={modal} transparent animationType="slide"><KeyboardAvoidingView style={s.bg} behavior={Platform.OS==='ios'?'padding':'height'}><View style={s.form}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:insets.bottom+30}}><Text style={s.formTitle}>{edit?'Ödevi Düzenle':'Ödev Ekle'}</Text>{seciliKonu?<View style={s.topicChosen}><Text style={s.chosenTitle}>📚 Konudan ödev</Text><Text>{seciliKonu.kitapAd||'Kitap'} • {seciliKonu.ad}</Text><Text style={s.muted}>{seciliKonu.baslangicSayfa||seciliKonu.bitisSayfa?`Sayfa ${seciliKonu.baslangicSayfa}-${seciliKonu.bitisSayfa}`:''}</Text></View>:null}<Text style={s.label}>Ödev</Text><TextInput style={s.input} value={aciklama} onChangeText={setAciklama} multiline placeholder="Ödev açıklaması"/><Text style={s.label}>Teslim Tarihi</Text><TouchableOpacity style={s.dateBtn} onPress={()=>setCal(true)}><Text>{teslim?displayDate(teslim):'📅 Tarih seçin'}</Text></TouchableOpacity><Text style={s.label}>Hedef</Text><View style={s.two}>{['sinif','bireysel'].map(x=><TouchableOpacity key={x} style={[s.choice,hedef===x&&s.active]} onPress={()=>{setHedef(x);setKitapSecili(null);setSeciliKonu(null)}}><Text style={hedef===x?s.activeT:{}}>{x==='sinif'?'👥 Tüm Sınıf':'👤 Bireysel'}</Text></TouchableOpacity>)}</View>{hedef==='bireysel'&&<><Text style={s.label}>Öğrenciler ({ids.length})</Text><ScrollView style={s.picker} nestedScrollEnabled>{ogr.map(x=><TouchableOpacity key={x.id} style={s.pick} onPress={()=>toggle(x.id)}><Text style={s.check}>{ids.includes(x.id)?'☑':'☐'}</Text><Text>{x.adSoyad}</Text></TouchableOpacity>)}</ScrollView></>}{(hedef==='sinif'||ids.length>0)&&<><Text style={s.label}>📚 Kayıtlı Kitaplar</Text>{uygunKitaplar.length?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.bookChoices}>{uygunKitaplar.map(k=><TouchableOpacity key={k.id} style={[s.bookChoice,kitapSecili?.id===k.id&&s.bookChoiceActive]} onPress={()=>{setKitapSecili(k);setSeciliKonu(null);setAciklama(k.ad+' - ')}}><Text style={kitapSecili?.id===k.id?s.activeT:s.bookChoiceText}>📖 {k.ad}</Text>{hedef==='sinif'&&k.ogrenciAd?<Text style={s.bookChoiceSub}>{k.ogrenciAd}</Text>:null}</TouchableOpacity>)}</ScrollView>:<Text style={s.muted}>Bu hedef için kayıtlı kitap bulunmuyor.</Text>}{kitapSecili&&<><Text style={s.label}>📖 Kitap Konuları</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.bookChoices}>{(hedef==='sinif'?kutuphaneKonulari.filter(k=>k.kitapId===kitapSecili.id):konular.filter(k=>k.kitapId===kitapSecili.id)).map(k=><TouchableOpacity key={k.id} style={[s.bookChoice,seciliKonu?.id===k.id&&s.bookChoiceActive]} onPress={()=>{setSeciliKonu(k);setAciklama((k.kitapAd||kitapSecili.ad)+' - '+k.ad)}}><Text style={seciliKonu?.id===k.id?s.activeT:s.bookChoiceText}>{k.ad}</Text><Text style={s.bookChoiceSub}>Sayfa {k.baslangicSayfa}-{k.bitisSayfa}</Text></TouchableOpacity>)}</ScrollView></>}</>}<TouchableOpacity style={s.save} onPress={kaydet}><Text style={s.saveT}>{edit?'Güncelle':'Kaydet'}</Text></TouchableOpacity><TouchableOpacity onPress={temiz} style={s.cancel}><Text>İptal</Text></TouchableOpacity></ScrollView></View></KeyboardAvoidingView></Modal><CalendarPicker visible={cal} value={teslim} onClose={()=>setCal(false)} onSelect={setTeslim}/><Modal visible={!!durum} transparent><View style={s.bg}><View style={s.status}><Text style={s.formTitle}>{durum?.name}</Text>{['yapildi','gec','yapilmadi'].map(d=>{const pasif=d==='yapildi'&&teslimTarihiGectiMi(durum?.o);return <TouchableOpacity key={d} disabled={pasif} style={[s.statusBtn,{borderColor:pasif?'#BDBDBD':renk[d],opacity:pasif?0.4:1}]} onPress={()=>durumGuncelle(durum.o,durum.id,d)}><Text style={{color:pasif?'#888':renk[d],fontWeight:'bold'}}>{ikon[d]} {d==='yapildi'?'Yaptı':d==='gec'?'Geç getirdi':'Yapmadı'}</Text></TouchableOpacity>})}<TouchableOpacity style={s.cancel} onPress={()=>setDurum(null)}><Text>İptal</Text></TouchableOpacity></View></View></Modal></SafeAreaView>}
const s=StyleSheet.create({wrap:{flex:1,backgroundColor:'#F1F8E9'},label:{fontWeight:'bold',color:'#2E7D32',paddingHorizontal:12,paddingTop:10,paddingBottom:6},chips:{paddingBottom:4},chip:{borderWidth:1,borderColor:'#C8E6C9',backgroundColor:'#fff',borderRadius:12,padding:9,marginLeft:10,minWidth:130},chipFixed:{width:150,borderWidth:1,borderColor:'#C8E6C9',backgroundColor:'#fff',borderRadius:12,padding:9,marginLeft:10},schoolTabs:{paddingHorizontal:12,paddingBottom:5},schoolTab:{backgroundColor:'#fff',borderWidth:1,borderColor:'#C8E6C9',borderRadius:10,padding:10,marginRight:8},schoolTabT:{fontSize:12,color:'#1B5E20',fontWeight:'600'},bookChoices:{paddingBottom:5},bookChoice:{width:190,borderWidth:1,borderColor:'#C8E6C9',borderRadius:9,padding:10,marginRight:7,backgroundColor:'#fff'},bookChoiceActive:{backgroundColor:'#2E7D32',borderColor:'#2E7D32'},bookChoiceText:{fontSize:12,color:'#1B5E20',fontWeight:'600'},bookChoiceSub:{fontSize:10,color:'#777',marginTop:3},muted:{fontSize:11,color:'#777'},chipT:{fontWeight:'600',color:'#333'},school:{fontSize:10,color:'#777',marginTop:3},due:{fontSize:10,color:'#1565C0',marginTop:3},active:{backgroundColor:'#2E7D32',borderColor:'#2E7D32'},activeT:{color:'#fff',fontWeight:'bold'},activeSub:{fontSize:10,color:'#C8E6C9',marginTop:3},add:{margin:12,backgroundColor:'#2E7D32',padding:14,borderRadius:10,alignItems:'center'},addT:{color:'#fff',fontWeight:'bold'},card:{backgroundColor:'#fff',borderRadius:12,padding:14,marginBottom:10},title:{fontSize:16,fontWeight:'bold',color:'#1B5E20'},topicMeta:{fontSize:11,color:'#1565C0',marginTop:4},meta:{fontSize:12,color:'#666',marginTop:5},stats:{marginTop:8},studentRow:{width:'100%',flexDirection:'row',paddingVertical:9,borderBottomWidth:1,borderBottomColor:'#eee',alignItems:'stretch'},statusCell:{width:'50%',minWidth:'50%',maxWidth:'50%',paddingRight:8,justifyContent:'center'},statusName:{width:'100%',minWidth:0},statusValue:{width:'100%',minWidth:0,textAlign:'center'},nextBox:{backgroundColor:'#E8F5E9',padding:10,borderTopWidth:1,borderColor:'#C8E6C9'},nextTitle:{fontSize:12,fontWeight:'bold',color:'#1B5E20',marginBottom:7},nextStudent:{backgroundColor:'#fff',borderRadius:10,padding:9,marginRight:8,width:220},nextName:{fontWeight:'bold',color:'#333',marginBottom:5},nextTopic:{backgroundColor:'#F9FBE7',borderRadius:8,padding:8,marginBottom:5},nextTopicText:{fontSize:11,color:'#1B5E20'},nextPage:{fontSize:10,color:'#777',marginTop:3},bg:{flex:1,backgroundColor:'rgba(0,0,0,.5)',justifyContent:'flex-end'},form:{backgroundColor:'#fff',borderTopLeftRadius:18,borderTopRightRadius:18,padding:20,maxHeight:'90%'},formTitle:{fontSize:19,fontWeight:'bold',color:'#1B5E20',marginBottom:8},input:{borderWidth:1,borderColor:'#C8E6C9',borderRadius:10,padding:12,minHeight:80,textAlignVertical:'top'},dateBtn:{borderWidth:1,borderColor:'#C8E6C9',borderRadius:10,padding:14},two:{flexDirection:'row',gap:8},choice:{flex:1,borderWidth:1,borderColor:'#C8E6C9',padding:12,borderRadius:9,alignItems:'center'},picker:{borderWidth:1,borderColor:'#ddd',borderRadius:10,maxHeight:220},pick:{flexDirection:'row',padding:11,borderBottomWidth:1,borderBottomColor:'#eee'},check:{fontSize:19,color:'#2E7D32',marginRight:8},save:{backgroundColor:'#2E7D32',padding:15,borderRadius:10,alignItems:'center',marginTop:16},saveT:{color:'#fff',fontWeight:'bold'},cancel:{padding:13,alignItems:'center'},cal:{backgroundColor:'#fff',borderRadius:18,padding:18},head:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},arrow:{fontSize:32,color:'#2E7D32'},calTitle:{fontSize:17,fontWeight:'bold',color:'#1B5E20'},week:{flexDirection:'row',marginVertical:8},weekT:{flex:1,textAlign:'center',fontSize:11,color:'#777'},grid:{flexDirection:'row',flexWrap:'wrap'},day:{width:'14.2857%',aspectRatio:1,alignItems:'center',justifyContent:'center'},dayT:{width:34,height:34,textAlign:'center',textAlignVertical:'center',borderRadius:17},daySel:{backgroundColor:'#2E7D32',color:'#fff'},status:{backgroundColor:'#fff',borderRadius:18,padding:20},statusBtn:{borderWidth:1,padding:13,borderRadius:10,marginVertical:4,alignItems:'center'},topicChosen:{backgroundColor:'#E8F5E9',padding:11,borderRadius:10,marginBottom:8},chosenTitle:{fontWeight:'bold',color:'#2E7D32'},muted:{fontSize:11,color:'#777',marginTop:3}});