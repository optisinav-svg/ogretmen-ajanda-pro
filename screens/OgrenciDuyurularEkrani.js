import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { auth, db } from '../firebaseConfig';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { loadStudentAnnouncements, markAnnouncementRead } from '../services/announcements';
import { formatAnnouncementDate, formatAnnouncementTime, groupAnnouncementsByDate } from '../utils/announcements';

export default function OgrenciDuyurularEkrani() {
  const uid = auth.currentUser?.uid;
  const [links, setLinks] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [feedWarning, setFeedWarning] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!uid) { setLoading(false); return; }
    setLoading(true);
    try {
      const [linkSnap, messageResult] = await Promise.all([
        getDocs(query(collection(db, 'ogretmenOgrenciBaglantilari'), where('ogrenciUid', '==', uid))),
        loadStudentAnnouncements().then(messages => ({ messages })).catch(error => ({ error })),
      ]);
      setLinks(linkSnap.docs.map(item => ({ id: item.id, ...item.data() })));
      setAnnouncements(messageResult.messages || []);
      setFeedWarning(messageResult.error ? 'Gelen kutusu şu an yüklenemedi. Canlı Rules/indeksler henüz etkin değilse bu beklenebilir; ekran önizlemesi kullanılabilir.' : '');
    } catch (error) {
      Alert.alert('Duyurular yüklenemedi', error?.message || 'Daha sonra yeniden deneyin.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const teachers = useMemo(() => {
    const map = new Map();
    for (const link of links) {
      if (link.durum === 'active' && link.izinler?.duyurular === true && link.ogretmenUid) {
        map.set(link.ogretmenUid, link.ogretmenHesapAdi || 'Öğretmen');
      }
    }
    for (const item of announcements) {
      if (item.ogretmenUid && !map.has(item.ogretmenUid)) map.set(item.ogretmenUid, item.ogretmenHesapAdi || 'Öğretmen');
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [links, announcements]);

  const visible = useMemo(() => teacherFilter === 'all'
    ? announcements
    : announcements.filter(item => item.ogretmenUid === teacherFilter), [announcements, teacherFilter]);
  const groups = useMemo(() => groupAnnouncementsByDate(visible), [visible]);

  const openMessage = async item => {
    setSelected(item);
    if (item.okundu) return;
    try {
      await markAnnouncementRead(item);
      setAnnouncements(previous => previous.map(row => row.id === item.id ? { ...row, okundu: true } : row));
      setSelected(previous => previous?.id === item.id ? { ...previous, okundu: true } : previous);
    } catch (error) {
      Alert.alert('Okundu bilgisi kaydedilemedi', error?.message || 'Duyuru açıldı ancak öğretmeninize okundu bilgisi iletilemedi.');
    }
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color="#2E7D32"/><Text style={s.muted}>Duyurular yükleniyor…</Text></View>;
  return <View style={s.root}>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.header}>
        <Text style={s.title}>Duyurularım</Text>
        <Text style={s.sub}>Eşleştiğiniz öğretmenlerden gelen duyurular burada görünür.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        <TouchableOpacity onPress={() => setTeacherFilter('all')} style={[s.filter, teacherFilter === 'all' && s.filterOn]}><Text style={[s.filterText, teacherFilter === 'all' && s.filterTextOn]}>Hepsi</Text></TouchableOpacity>
        {teachers.map(item => <TouchableOpacity key={item.id} onPress={() => setTeacherFilter(item.id)} style={[s.filter, teacherFilter === item.id && s.filterOn]}><Text style={[s.filterText, teacherFilter === item.id && s.filterTextOn]}>{item.name}</Text></TouchableOpacity>)}
      </ScrollView>
      {feedWarning ? <View style={s.emptyCard}>
        <Text style={s.emptyTitle}>Gelen kutusu erişilemiyor</Text>
        <Text style={s.muted}>{feedWarning}</Text>
      </View> : !groups.length && <View style={s.emptyCard}>
        <Text style={s.emptyTitle}>{announcements.length ? 'Bu öğretmenden duyuru yok' : 'Henüz duyuru yok'}</Text>
        <Text style={s.muted}>{announcements.length ? 'Başka bir öğretmen seçin veya Hepsi filtresine dönün.' : teachers.length ? 'Öğretmenleriniz size duyuru gönderdiğinde burada görünecek.' : 'Öğretmeninizden QR eşleşmesinde Duyurular iznini açmasını isteyin.'}</Text>
      </View>}
      {groups.map(group => <View key={group.key}>
        <View style={s.dateDivider}><View style={s.line}/><Text style={s.dateLabel}>{group.label}</Text><View style={s.line}/></View>
        {group.items.map(item => <TouchableOpacity key={item.id} style={s.messageCard} onPress={() => openMessage(item)}>
          <Text style={s.teacher}>{item.ogretmenHesapAdi || teachers.find(x => x.id === item.ogretmenUid)?.name || 'Öğretmen'}</Text>
          <Text style={s.messagePreview} numberOfLines={4}>{item.metin}</Text>
          <Text style={s.time}>{formatAnnouncementTime(item.gonderimZamani)}{item.okundu ? ' · Okundu' : ' · Açmak için dokunun'}</Text>
        </TouchableOpacity>)}
      </View>)}
      <TouchableOpacity style={s.refresh} onPress={load}><Text style={s.refreshText}>Yenile</Text></TouchableOpacity>
    </ScrollView>

    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
      <View style={s.modalBg}>
        <View style={s.modal}>
          {!!selected && <>
            <Text style={s.modalTeacher}>{selected.ogretmenHesapAdi || 'Öğretmen'}</Text>
            <Text style={s.modalDate}>{formatAnnouncementDate(selected.gonderimZamani)} · {formatAnnouncementTime(selected.gonderimZamani)}</Text>
            <ScrollView style={s.modalBody}><Text style={s.modalMessage}>{selected.metin}</Text></ScrollView>
          </>}
          <TouchableOpacity style={s.close} onPress={() => setSelected(null)}><Text style={s.closeText}>Kapat</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F8E9' }, content: { padding: 14, paddingBottom: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F8E9', padding: 24 },
  header: { backgroundColor: '#2E7D32', borderRadius: 14, padding: 16, marginBottom: 12 }, title: { color: '#fff', fontSize: 19, fontWeight: 'bold' }, sub: { color: '#E8F5E9', fontSize: 12, lineHeight: 18, marginTop: 5 },
  filters: { alignItems: 'center', paddingBottom: 11, gap: 7 }, filter: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#DCE8DC' }, filterOn: { backgroundColor: '#2E7D32', borderColor: '#2E7D32' }, filterText: { color: '#455A64', fontSize: 11, fontWeight: '600' }, filterTextOn: { color: '#fff' },
  dateDivider: { flexDirection: 'row', alignItems: 'center', gap: 9, marginVertical: 9 }, line: { height: 1, backgroundColor: '#C8D8C8', flex: 1 }, dateLabel: { color: '#607D68', fontSize: 11, fontWeight: 'bold' },
  messageCard: { backgroundColor: '#fff', borderRadius: 12, padding: 13, marginBottom: 9, borderLeftWidth: 3, borderLeftColor: '#66BB6A', elevation: 1 }, teacher: { color: '#1B5E20', fontSize: 12, fontWeight: 'bold', marginBottom: 5 }, messagePreview: { color: '#37474F', fontSize: 13, lineHeight: 19 }, time: { color: '#78909C', fontSize: 10, marginTop: 8, textAlign: 'right' },
  emptyCard: { backgroundColor: '#fff', padding: 18, borderRadius: 12, marginTop: 10 }, emptyTitle: { color: '#1B5E20', fontSize: 15, fontWeight: 'bold', marginBottom: 6 }, muted: { color: '#607D8B', fontSize: 12, lineHeight: 18 }, refresh: { alignItems: 'center', padding: 13 }, refreshText: { color: '#2E7D32', fontWeight: 'bold' },
  modalBg: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.45)' }, modal: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, maxHeight: '85%' }, modalTeacher: { color: '#1B5E20', fontWeight: 'bold', fontSize: 18 }, modalDate: { color: '#78909C', fontSize: 11, marginTop: 4 }, modalBody: { marginTop: 16, minHeight: 80 }, modalMessage: { color: '#263238', fontSize: 15, lineHeight: 23 }, close: { backgroundColor: '#2E7D32', borderRadius: 9, alignItems: 'center', padding: 12, marginTop: 14 }, closeText: { color: '#fff', fontWeight: 'bold' },
});
