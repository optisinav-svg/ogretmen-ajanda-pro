'use strict';

const EMAIL_KEY = '@ogretmenAjandaPro_hatirlananEposta';
const REMEMBER_KEY = '@ogretmenAjandaPro_beniHatirla';
const SECURE_PASSWORD_KEY = 'ogretmenAjandaPro.secureRememberedPassword.v1';
const LEGACY_PASSWORD_KEYS = ['@ogretmenAjandaPro_hatirlananSifre'];

async function loadRememberedCredentials(asyncStorage, secureStore) {
  const [rememberValue, emailValue, passwordValue] = await Promise.all([
    asyncStorage.getItem(REMEMBER_KEY),
    asyncStorage.getItem(EMAIL_KEY),
    secureStore.getItemAsync(SECURE_PASSWORD_KEY).catch(() => null),
  ]);
  await Promise.all(LEGACY_PASSWORD_KEYS.map(key => asyncStorage.removeItem(key).catch(() => {})));
  const enabled = rememberValue !== 'false';
  if (!enabled) await secureStore.deleteItemAsync(SECURE_PASSWORD_KEY).catch(() => {});
  return {
    enabled,
    email: enabled ? emailValue || '' : '',
    password: enabled ? passwordValue || '' : '',
  };
}

async function saveRememberedCredentials(asyncStorage, secureStore, { enabled, email, password }) {
  if (!enabled) {
    await secureStore.deleteItemAsync(SECURE_PASSWORD_KEY);
    await asyncStorage.multiSet([[REMEMBER_KEY, 'false'], [EMAIL_KEY, '']]);
    await Promise.all(LEGACY_PASSWORD_KEYS.map(key => asyncStorage.removeItem(key).catch(() => {})));
    return;
  }

  await asyncStorage.multiSet([[REMEMBER_KEY, 'true'], [EMAIL_KEY, String(email || '').trim()]]);
  if (password) await secureStore.setItemAsync(SECURE_PASSWORD_KEY, password);
  else await secureStore.deleteItemAsync(SECURE_PASSWORD_KEY);
  await Promise.all(LEGACY_PASSWORD_KEYS.map(key => asyncStorage.removeItem(key).catch(() => {})));
}

async function clearRememberedCredentials(asyncStorage, secureStore) {
  await secureStore.deleteItemAsync(SECURE_PASSWORD_KEY);
  await asyncStorage.multiSet([[REMEMBER_KEY, 'false'], [EMAIL_KEY, '']]);
  await Promise.all(LEGACY_PASSWORD_KEYS.map(key => asyncStorage.removeItem(key).catch(() => {})));
}

module.exports = {
  EMAIL_KEY,
  REMEMBER_KEY,
  SECURE_PASSWORD_KEY,
  LEGACY_PASSWORD_KEYS,
  loadRememberedCredentials,
  saveRememberedCredentials,
  clearRememberedCredentials,
};
