import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, findNodeHandle, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { donemUygun, donemDuzenlemeyeAcik, donemYiliBugun } from '../utils/donem';
import { getAnnouncementStudentEligibility, resolveAnnouncementRecipients, formatAnnouncementDate, formatAnnouncementTime, sortAnnouncements } from '../utils/announcements';
import { loadTeacherAnnouncements, sendAnnouncementToRecipients } from '../services/announcements';

const periodYear = route => Number(route?.params?.donemYili || donemYiliBugun());
const studentName = student => student.adSoyad || [student.ad, student.soyad].filter(Boolean).join(' ') || 'Öğrenci';

export default function DuyurularEkrani({ route }) {
  const uid = auth.currentUser?.uid;
  const year = periodYear(route);
  const periodEditable = donemDuzenlemeyeAcik(year);
  const [schools, setSchools] = useState([]);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [links, setLinks] = useState([]);
  const [teacherName, setTeacherName] = useState('');
  const [announcements, setAnnouncements] = useState([]);
  const [historyWarning, setHistoryWarning] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [scope, setScope] = useState('school');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const messageInputRef = useRef(null);

  const load = useCallback(async () => {
    if (!uid) { setLoading(false); return; }
    setLoading(true);
    try {
      const profileSnap = await getDoc(doc(db, 'kullanicilar', uid));
      if (!profileSnap.exists() || profileSnap.get('rol') !== 'ogretmen') {
        Alert.alert('Erişim yok', 'Duyuru gönderme ekranı yalnızca öğretmen hesapları içindir.');
        return;
      }
      const [schoolSnap, classSnap, studentSnap, linkSnap, historyResult] = await Promise.all([
        getDocs(query(collection(db, 'okullar'), where('uid', '==', uid))),
        getDocs(query(collection(db, 'siniflar'), where('uid', '==', uid))),
        getDocs(query(collection(db, 'ogrenciler'), where('uid', '==', uid))),
        getDocs(query(collection(db, 'ogretmenOgrenciBaglantilari'), where('ogretmenUid', '==', uid))),
        loadTeacherAnnouncements().then(data => ({ data })).catch(error => ({ error })),
      ]);
      const nextClasses = classSnap.docs.map(item => ({ id: item.id, ...item.data() }))
        .filter(item => donemUygun(item, year) && !item.ozelTur && !item.arsivlendi && item.arsivDurumu !== 'isleniyor');
      const classesById = new Map(nextClasses.map(item => [item.id, item]));
      const schoolMap = new Map(schoolSnap.docs.map(item => [item.id, { id: item.id, ...item.data() }]));
      for (const item of nextClasses) {
        const id = item.okulId || `legacy:${item.okulAd || 'Okul belirtilmemiş'}`;
        if (!schoolMap.has(id)) schoolMap.set(id, { id, ad: item.okulAd || 'Okul belirtilmemiş' });
      }
      const relevantSchoolKeys = new Set(nextClasses.map(item => item.okulId || `legacy:${item.okulAd || 'Okul belirtilmemiş'}`));
      const nextSchools = [...schoolMap.values()].filter(item => relevantSchoolKeys.has(item.id))
        .sort((a, b) => String(a.ad || '').localeCompare(String(b.ad || ''), 'tr'));
      const nextStudents = studentSnap.docs.map(item => ({ id: item.id, ...item.data() }))
        .filter(item => donemUygun(item, year) && classesById.has(item.sinifId))
        .map(item => {
          const classRecord = classesById.get(item.sinifId);
          return {
            ...item,
            sinif: classRecord,
            okulId: item.okulId || classRecord.okulId || '',
            schoolKey: item.okulId || classRecord.okulId || `legacy:${classRecord.okulAd || 'Okul belirtilmemiş'}`,
            okulAd: item.okulAd || classRecord.okulAd || '',
            sinifAd: item.sinifAd || classRecord.ad || '',
          };
        }).sort((a, b) => studentName(a).localeCompare(studentName(b), 'tr'));
      const nextLinks = linkSnap.docs.map(item => ({ id: item.id, ...item.data() })).filter(item => item.durum === 'active');
      setSchools(nextSchools);
      setClasses(nextClasses);
      setStudents(nextStudents);
      setLinks(nextLinks);
      setTeacherName(profileSnap.get('kullaniciAdi') || auth.currentUser?.displayName || 'Öğretmen');
      setAnnouncements(historyResult.data || []);
      setHistoryWarning(historyResult.error ? 'Gönderim geçmişi şu an yüklenemedi. Canlı Rules/indeksler henüz etkin değilse bu beklenebilir; roster önizlemesi kullanılabilir.' : '');
      setSelectedSchoolId(previous => nextSchools.some(item => item.id === previous) ? previous : '');
      setSelectedClassId(previous => nextClasses.some(item => item.id === previous) ? previous : '');
    } catch (error) {
      Alert.alert('Duyurular yüklenemedi', error?.message || 'İnternet bağlantınızı kontrol edip yeniden deneyin.');
    } finally {
      setLoading(false);
    }
  }, [uid, year]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const selectedSchool = schools.find(item => item.id === selectedSchoolId);
  const schoolClasses = useMemo(() => classes.filter(item => {
    const id = item.okulId || `legacy:${item.okulAd || 'Okul belirtilmemiş'}`;
    return id === selectedSchoolId;
  }).sort((a, b) => String(a.ad || '').localeCompare(String(b.ad || ''), 'tr')), [classes, selectedSchoolId]);
  const classStudents = useMemo(() => students.filter(item => item.sinifId === selectedClassId), [students, selectedClassId]);

  const targetType = scope === 'school' ? 'school' : scope === 'class' ? 'class' : 'students';
  const recipients = useMemo(() => resolveAnnouncementRecipients({
    targetType,
    schoolId: selectedSchoolId,
    classId: selectedClassId,
    selectedStudentIds,
    students,
    links,
  }), [targetType, selectedSchoolId, selectedClassId, selectedStudentIds, students, links]);
  const targetCandidates = scope === 'school'
    ? students.filter(item => item.schoolKey === selectedSchoolId)
    : scope === 'class' || scope === 'students'
      ? classStudents.filter(item => scope !== 'students' || selectedStudentIds.includes(item.id))
      : [];
  const skippedCount = Math.max(0, targetCandidates.length - recipients.length);
  const targetName = scope === 'school'
    ? selectedSchool?.ad || 'Okul'
    : scope === 'class'
      ? schoolClasses.find(item => item.id === selectedClassId)?.ad || 'Sınıf'
      : `${selectedStudentIds.length} öğrenci`;

  const studentEligibility = student => getAnnouncementStudentEligibility(student, links);
  const toggleStudent = id => setSelectedStudentIds(previous => previous.includes(id)
    ? previous.filter(item => item !== id)
    : [...previous, id]);

  const send = async () => {
    if (!String(text).trim()) return Alert.alert('Duyuru metni gerekli', 'Göndermeden önce duyuru metnini yazın.');
    if (!selectedSchoolId) return Alert.alert('Okul seçin', 'Önce bir okul seçin.');
    if ((scope === 'class' || scope === 'students') && !selectedClassId) return Alert.alert('Sınıf seçin', 'Önce bir sınıf seçin.');
    if (scope === 'students' && selectedStudentIds.length === 0) return Alert.alert('Öğrenci seçin', 'En az bir öğrenci seçin.');
    if (!recipients.length) return Alert.alert('İzinli alıcı bulunamadı', 'Seçtiğiniz öğrencilerden hiçbiri için etkin QR eşleşmesi ve açık Duyurular izni bulunamadı. Öğrenci Hesapları ekranından bağlantı ve izinleri kontrol edin.');
    Alert.alert('Duyuruyu gönder', `${recipients.length} öğrenci hesabının gelen kutusuna kaydedilecek.${skippedCount ? ` ${skippedCount} öğrenci bağlantısı veya izni olmadığı için dışarıda kalacak.` : ''}`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Gönder', onPress: async () => {
        setSending(true);
        try {
          const result = await sendAnnouncementToRecipients({
            text,
            recipients,
            teacherName,
            target: { tur: targetType, ad: targetName },
          });
          setText('');
          await load();
          Alert.alert('Duyuru kaydedildi', `${result.sentCount} öğrenci hesabının gelen kutusuna kaydedildi. Tek tik bu kayıt işlemini gösterir; telefona anlık push bildirimi gönderilmez.`);
        } catch (error) {
          await load();
          const sentCount = Number(error?.sentCount || 0);
          Alert.alert(sentCount ? 'Duyuru kısmen kaydedildi' : 'Duyuru gönderilemedi', sentCount
            ? `${sentCount}/${error.totalCount || recipients.length} öğrenci hesabına kaydedildi. Bağlantı kesildi; tekrar göndermeden önce gönderim geçmişini yenileyin. ${error.message || ''}`
            : error?.message || 'Duyuru kaydedilemedi.');
        } finally {
          setSending(false);
        }
      } },
    ]);
  };

  const grouped = useMemo(() => {
    const map = new Map();
    for (const item of announcements) {
      const id = item.mesajId || item.id;
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(item);
    }
    return [...map.entries()].map(([id, items]) => ({
      id,
      items: sortAnnouncements(items, 'asc'),
      latest: items[0],
    })).sort((a, b) => (b.latest.gonderimZamani?.toMillis?.() || 0) - (a.latest.gonderimZamani?.toMillis?.() || 0));
  }, [announcements]);

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color="#2E7D32"/><Text style={s.muted}>Duyurular yükleniyor…</Text></View>;
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'} contentContainerStyle={s.content}>
      <View style={s.info}>
        <Text style={s.title}>Öğretmen Duyuruları</Text>
        <Text style={s.muted}>Okul → sınıf → öğrenci sırasıyla hedef seçin. Yalnızca etkin bağlantısı ve “Duyurular” izni açık öğrenciler alıcı olur.</Text>
      </View>
      <View style={s.card}>
        <Text style={s.heading}>1. Okul seçin</Text>
        {!schools.length && <Text style={s.muted}>Bu dönemde okul kaydı bulunamadı.</Text>}
        <View style={s.options}>{schools.map(item => <TouchableOpacity key={item.id} onPress={() => { setSelectedSchoolId(item.id); setSelectedClassId(''); setSelectedStudentIds([]); setScope('school'); }} style={[s.option, selectedSchoolId === item.id && s.optionOn]}><Text style={[s.optionText, selectedSchoolId === item.id && s.optionTextOn]}>{item.ad || 'Okul adı yok'}</Text></TouchableOpacity>)}</View>

        {!!selectedSchoolId && <>
          <Text style={[s.heading, s.stepGap]}>2. Hedef kapsamını seçin</Text>
          <View style={s.row}>
            <TouchableOpacity style={[s.choice, scope === 'school' && s.choiceOn]} onPress={() => { setScope('school'); setSelectedClassId(''); setSelectedStudentIds([]); }}><Text style={[s.choiceText, scope === 'school' && s.choiceTextOn]}>Tüm okul</Text></TouchableOpacity>
            <TouchableOpacity style={[s.choice, (scope === 'class' || scope === 'students') && s.choiceOn]} onPress={() => { setScope('class'); setSelectedStudentIds([]); }}><Text style={[s.choiceText, (scope === 'class' || scope === 'students') && s.choiceTextOn]}>Sınıf seç</Text></TouchableOpacity>
          </View>
        </>}

        {(scope === 'class' || scope === 'students') && !!selectedSchoolId && <>
          <Text style={[s.heading, s.stepGap]}>3. Sınıf seçin</Text>
          {!schoolClasses.length && <Text style={s.muted}>Bu okulda bu dönem için sınıf bulunamadı.</Text>}
          {schoolClasses.map(item => <TouchableOpacity key={item.id} onPress={() => { setSelectedClassId(item.id); setSelectedStudentIds([]); setScope('class'); }} style={[s.listRow, selectedClassId === item.id && s.listRowOn]}><Text style={s.listTitle}>{item.ad}</Text><Text style={s.listSub}>{item.kademe ? `${item.kademe}. Sınıf` : ''}{item.ders ? ` · ${item.ders}` : ''}</Text></TouchableOpacity>)}
        </>}

        {!!selectedClassId && !!(scope === 'class' || scope === 'students') && <>
          <Text style={[s.heading, s.stepGap]}>4. Tüm sınıf mı, seçili öğrenciler mi?</Text>
          <View style={s.row}>
            <TouchableOpacity style={[s.choice, scope === 'class' && s.choiceOn]} onPress={() => { setScope('class'); setSelectedStudentIds([]); }}><Text style={[s.choiceText, scope === 'class' && s.choiceTextOn]}>Tüm sınıf</Text></TouchableOpacity>
            <TouchableOpacity style={[s.choice, scope === 'students' && s.choiceOn]} onPress={() => setScope('students')}><Text style={[s.choiceText, scope === 'students' && s.choiceTextOn]}>Öğrenci seç</Text></TouchableOpacity>
          </View>
        </>}

        {(scope === 'class' || scope === 'students') && !!selectedClassId && <>
          <Text style={[s.heading, s.stepGap]}>{scope === 'students' ? '5. Öğrenci seçin' : '5. Sınıf listesi'}</Text>
          <Text style={s.muted}>Sınıftaki bütün öğrenciler görünür. Yalnızca etkin eşleşmesi ve açık Duyurular izni olanlar işaretlenebilir.</Text>
          {!classStudents.length && <Text style={s.muted}>Bu sınıfta öğrenci bulunamadı.</Text>}
          {classStudents.map(item => {
            const selected = selectedStudentIds.includes(item.id);
            const eligibility = studentEligibility(item);
            const eligible = eligibility.selectable;
            const status = eligibility.label;
            if (scope !== 'students') return <View key={item.id} style={s.studentRow}>
              <Text style={[s.listTitle, { flex: 1 }]}>{studentName(item)}</Text>
              <Text style={[s.permissionHint, !eligible && s.permissionHintOff]}>{status}</Text>
            </View>;
            return <TouchableOpacity key={item.id} disabled={!eligible} onPress={() => toggleStudent(item.id)} style={[s.studentRow, !eligible && s.studentRowDisabled]}>
              <View style={[s.check, selected && s.checkOn]}><Text style={s.checkText}>{selected ? '✓' : ''}</Text></View>
              <Text style={[s.listTitle, { flex: 1 }]}>{studentName(item)}</Text>
              <Text style={[s.permissionHint, !eligible && s.permissionHintOff]}>{status}</Text>
            </TouchableOpacity>;
          })}
        </>}
      </View>

      <View style={s.card}>
        <Text style={s.heading}>Duyuru metni</Text>
        <TextInput ref={messageInputRef} onFocus={() => requestAnimationFrame(() => {
          const inputNode = findNodeHandle(messageInputRef.current);
          const responder = scrollRef.current?.getScrollResponder?.();
          if (inputNode != null && responder?.scrollResponderScrollNativeHandleToKeyboard) {
            responder.scrollResponderScrollNativeHandleToKeyboard(inputNode, 140, true);
          }
        })} style={s.input} value={text} onChangeText={setText} multiline scrollEnabled maxLength={2000} textAlignVertical="top" placeholder="Duyuru metninizi yazın…" editable={!sending}/>
        <Text style={s.counter}>{text.length}/2000 karakter</Text>
        {!periodEditable && <Text style={s.periodWarning}>Seçili dönem geçmiş olduğu için duyuru gönderilemez. Gönderim için açık döneme geçin.</Text>}
        {!!selectedSchoolId && <Text style={s.preview}>{recipients.length} izinli öğrenci alacak{skippedCount ? ` · ${skippedCount} öğrenci bağlantı/izin nedeniyle dışarıda` : ''} · Hedef: {targetName}</Text>}
        <TouchableOpacity style={[s.primary, (sending || recipients.length === 0) && s.disabled]} disabled={sending || recipients.length === 0 || !periodEditable} onPress={send}>
          {sending ? <ActivityIndicator color="#fff"/> : <Text style={s.primaryText}>Duyuruyu Gönder</Text>}
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <View style={s.historyHeader}><Text style={s.heading}>Gönderilen duyurular</Text><TouchableOpacity disabled={sending} onPress={load}><Text style={s.refresh}>Yenile</Text></TouchableOpacity></View>
        {!grouped.length && <Text style={s.muted}>Henüz gönderilmiş duyuru yok.</Text>}
        {grouped.map(group => {
          const first = group.items[0];
          const readCount = group.items.filter(item => item.okundu === true).length;
          return <View key={group.id} style={s.historyCard}>
            <Text style={s.historyTarget}>{first.hedefAdi || 'Seçilen öğrenci(ler)'}</Text>
            <Text style={s.historyMeta}>{formatAnnouncementDate(first.gonderimZamani)} · {formatAnnouncementTime(first.gonderimZamani)} · {readCount}/{group.items.length} okudu</Text>
            <Text style={s.message}>{first.metin}</Text>
            {group.items.slice(0, 20).map(item => <View key={item.id} style={s.receiptRow}>
              <Text style={s.receiptName} numberOfLines={1}>{item.ogrenciAdSoyad || 'Öğrenci'}</Text>
              <Text style={s.receiptTick}>{item.okundu ? '✓✓' : item.teslimEdildi ? '✓' : '·'}</Text>
            </View>)}
            {group.items.length > 20 && <Text style={s.muted}>İlk 20 alıcı gösteriliyor. Toplam {group.items.length} öğrenci.</Text>}
          </View>;
        })}
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F8E9' }, content: { padding: 14, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F8E9', padding: 24 },
  info: { backgroundColor: '#E8F5E9', borderRadius: 13, padding: 15, marginBottom: 12 },
  title: { color: '#1B5E20', fontSize: 19, fontWeight: 'bold', marginBottom: 6 },
  heading: { color: '#1B5E20', fontSize: 15, fontWeight: 'bold', marginBottom: 9 },
  muted: { color: '#607D8B', fontSize: 12, lineHeight: 18 }, card: { backgroundColor: '#fff', padding: 14, borderRadius: 13, marginBottom: 12, elevation: 2 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, option: { backgroundColor: '#F5F7F5', borderColor: '#DDE6DD', borderWidth: 1, borderRadius: 9, padding: 10 }, optionOn: { backgroundColor: '#E8F5E9', borderColor: '#2E7D32' }, optionText: { color: '#455A64', fontSize: 12 }, optionTextOn: { color: '#1B5E20', fontWeight: 'bold' },
  row: { flexDirection: 'row', gap: 8 }, choice: { flex: 1, borderWidth: 1, borderColor: '#C8E6C9', padding: 11, borderRadius: 9, alignItems: 'center' }, choiceOn: { backgroundColor: '#E8F5E9', borderColor: '#2E7D32' }, choiceText: { color: '#455A64', fontSize: 12, fontWeight: '600' }, choiceTextOn: { color: '#1B5E20' }, stepGap: { marginTop: 17 },
  listRow: { backgroundColor: '#FAFFF7', borderWidth: 1, borderColor: '#E0E8E0', padding: 11, borderRadius: 9, marginBottom: 7 }, listRowOn: { borderColor: '#2E7D32', backgroundColor: '#E8F5E9' }, listTitle: { color: '#263238', fontSize: 13, fontWeight: '600' }, listSub: { color: '#607D8B', fontSize: 11, marginTop: 3 },
  studentRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: '#EDF1ED', gap: 8 }, check: { height: 22, width: 22, borderColor: '#81C784', borderWidth: 1, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, checkOn: { backgroundColor: '#2E7D32', borderColor: '#2E7D32' }, checkText: { color: '#fff', fontWeight: 'bold' }, permissionHint: { color: '#2E7D32', fontSize: 9, marginLeft: 'auto' }, permissionHintOff: { color: '#90A4AE' }, studentRowDisabled: { opacity: 0.55 },
  input: { minHeight: 115, maxHeight: 190, borderColor: '#C8E6C9', borderWidth: 1, borderRadius: 9, padding: 11, fontSize: 14, color: '#263238' }, counter: { color: '#90A4AE', fontSize: 10, textAlign: 'right', marginTop: 4 }, periodWarning: { color: '#B71C1C', fontSize: 11, marginTop: 9 }, preview: { color: '#455A64', fontSize: 12, marginTop: 9, lineHeight: 17 }, primary: { marginTop: 12, backgroundColor: '#2E7D32', borderRadius: 9, padding: 13, alignItems: 'center' }, primaryText: { color: '#fff', fontWeight: 'bold' }, disabled: { opacity: 0.5 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, historyWarning: { color: '#8D4B00', fontSize: 11, lineHeight: 16, marginBottom: 8 }, refresh: { color: '#2E7D32', fontWeight: 'bold' }, historyCard: { borderTopWidth: 1, borderColor: '#E8F5E9', paddingTop: 10, marginTop: 8 }, historyTarget: { color: '#1B5E20', fontWeight: 'bold', fontSize: 13 }, historyMeta: { color: '#78909C', fontSize: 10, marginTop: 3 }, message: { color: '#37474F', fontSize: 13, lineHeight: 18, marginVertical: 8 }, receiptRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }, receiptName: { color: '#455A64', flex: 1, fontSize: 11 }, receiptTick: { color: '#2E7D32', fontWeight: 'bold', fontSize: 13, minWidth: 26, textAlign: 'right' },
});
