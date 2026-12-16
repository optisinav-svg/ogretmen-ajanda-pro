'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EMAIL_KEY,
  REMEMBER_KEY,
  SECURE_PASSWORD_KEY,
  LEGACY_PASSWORD_KEYS,
  loadRememberedCredentials,
  saveRememberedCredentials,
  clearRememberedCredentials,
} = require('../utils/rememberedCredentials');

function stores(initial = {}) {
  const values = new Map(Object.entries(initial));
  const secureValues = new Map();
  const asyncStorage = {
    async getItem(key) { return values.has(key) ? values.get(key) : null; },
    async setItem(key, value) { values.set(key, value); },
    async multiSet(entries) { entries.forEach(([key, value]) => values.set(key, value)); },
    async removeItem(key) { values.delete(key); },
  };
  const secureStore = {
    async getItemAsync(key) { return secureValues.has(key) ? secureValues.get(key) : null; },
    async setItemAsync(key, value) { secureValues.set(key, value); },
    async deleteItemAsync(key) { secureValues.delete(key); },
  };
  return { values, secureValues, asyncStorage, secureStore };
}

test('hatırlama açıksa e-posta ve SecureStore parolası giriş alanlarına geri yüklenir', async () => {
  const state = stores({ [REMEMBER_KEY]: 'true', [EMAIL_KEY]: 'teacher@example.com' });
  state.secureValues.set(SECURE_PASSWORD_KEY, 'secret123');
  const loaded = await loadRememberedCredentials(state.asyncStorage, state.secureStore);
  assert.deepEqual(loaded, { enabled: true, email: 'teacher@example.com', password: 'secret123' });
});

test('hatırlama kapalıysa kayıtlı parola boşaltılır ve eski parola anahtarı silinir', async () => {
  const state = stores({ [REMEMBER_KEY]: 'false', [EMAIL_KEY]: 'teacher@example.com', [LEGACY_PASSWORD_KEYS[0]]: 'plaintext-old' });
  state.secureValues.set(SECURE_PASSWORD_KEY, 'secret123');
  const loaded = await loadRememberedCredentials(state.asyncStorage, state.secureStore);
  assert.deepEqual(loaded, { enabled: false, email: '', password: '' });
  assert.equal(state.secureValues.has(SECURE_PASSWORD_KEY), false);
  assert.equal(state.values.has(LEGACY_PASSWORD_KEYS[0]), false);
});

test('yalnızca açıkça seçilip başarılı girişte çağrıldığında SecureStore’a parola kaydeder', async () => {
  const state = stores();
  await saveRememberedCredentials(state.asyncStorage, state.secureStore, {
    enabled: true,
    email: ' Teacher@Example.com ',
    password: 'secret123',
  });
  assert.equal(state.values.get(EMAIL_KEY), 'Teacher@Example.com');
  assert.equal(state.values.get(REMEMBER_KEY), 'true');
  assert.equal(state.secureValues.get(SECURE_PASSWORD_KEY), 'secret123');
  assert.equal(state.values.has(LEGACY_PASSWORD_KEYS[0]), false);
});

test('hatırlama kapatıldığında parola ve e-posta kayıtları kaldırılır', async () => {
  const state = stores({ [REMEMBER_KEY]: 'true', [EMAIL_KEY]: 'teacher@example.com' });
  state.secureValues.set(SECURE_PASSWORD_KEY, 'secret123');
  await clearRememberedCredentials(state.asyncStorage, state.secureStore);
  assert.equal(state.values.get(REMEMBER_KEY), 'false');
  assert.equal(state.values.get(EMAIL_KEY), '');
  assert.equal(state.secureValues.has(SECURE_PASSWORD_KEY), false);
});
