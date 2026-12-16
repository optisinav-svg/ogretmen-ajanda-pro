'use strict';

const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

function formatIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getNewEntryDateDefaults(selectedDate) {
  if (!selectedDate) return { startDate: '', endDate: '', weekday: '' };
  const parsed = new Date(`${selectedDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return { startDate: '', endDate: '', weekday: '' };
  return {
    startDate: selectedDate,
    endDate: '',
    weekday: WEEKDAYS[(parsed.getDay() + 6) % 7],
  };
}

function shiftMonthStart(selectedDate, direction) {
  const parsed = new Date(`${selectedDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return selectedDate;
  return formatIsoDate(new Date(parsed.getFullYear(), parsed.getMonth() + direction, 1));
}

function getMonthSwipeDirection(dx, dy, threshold = 50) {
  if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy) * 1.25) return 0;
  return dx < 0 ? 1 : -1;
}

module.exports = { getNewEntryDateDefaults, shiftMonthStart, getMonthSwipeDirection };
