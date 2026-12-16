'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getNewEntryDateDefaults,
  shiftMonthStart,
  getMonthSwipeDirection,
} = require('../utils/calendarInteraction');

test('seçilen aylık takvim tarihi yeni ders ve etkinliğin başlangıcı olur', () => {
  assert.deepEqual(getNewEntryDateDefaults('2027-01-08'), {
    startDate: '2027-01-08',
    endDate: '',
    weekday: 'Cuma',
  });
});

test('takvim tarihi yoksa yeni kayıt tarihlerini boş bırakır', () => {
  assert.deepEqual(getNewEntryDateDefaults(''), {
    startDate: '',
    endDate: '',
    weekday: '',
  });
});

test('ay ileri kaydırması yıl geçişini doğru yapar', () => {
  assert.equal(shiftMonthStart('2026-12-15', 1), '2027-01-01');
});

test('ay geri kaydırması yıl geçişini doğru yapar', () => {
  assert.equal(shiftMonthStart('2027-01-08', -1), '2026-12-01');
});

test('yatay kaydırmalar ayı değiştirir, dikey kaydırma değiştirmez', () => {
  assert.equal(getMonthSwipeDirection(-80, 4), 1);
  assert.equal(getMonthSwipeDirection(80, 4), -1);
  assert.equal(getMonthSwipeDirection(20, 70), 0);
  assert.equal(getMonthSwipeDirection(-35, 4), 0);
});
