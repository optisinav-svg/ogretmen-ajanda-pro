function grupEtkinlikKayitlari(etkinlik, tumEtkinlikler = []) {
  if (!etkinlik) return [];
  if (Array.isArray(etkinlik.members)) return etkinlik.members;
  if (!etkinlik.eventGroupId) return [etkinlik];
  return tumEtkinlikler.filter(item => item.eventGroupId === etkinlik.eventGroupId);
}

function gunlukEtkinlikGruplari(etkinlikler = []) {
  const gruplar = new Map();
  etkinlikler.forEach(etkinlik => {
    const anahtar = etkinlik.eventGroupId || etkinlik.id;
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, []);
    gruplar.get(anahtar).push(etkinlik);
  });
  return Array.from(gruplar.values()).map(members => ({
    ...members[0],
    members,
  }));
}

function gunlukProgramiSirala(dersler = [], etkinlikGruplari = []) {
  return [
    ...dersler.map(item => ({ kind: 'ders', item })),
    ...etkinlikGruplari.map(item => ({ kind: 'bireysel', item })),
  ].sort((a, b) => {
    const saatFarki = String(a.item.baslangicSaat || '').localeCompare(String(b.item.baslangicSaat || ''));
    if (saatFarki) return saatFarki;
    return a.kind === b.kind ? 0 : a.kind === 'ders' ? -1 : 1;
  });
}

module.exports = {
  grupEtkinlikKayitlari,
  gunlukEtkinlikGruplari,
  gunlukProgramiSirala,
};
