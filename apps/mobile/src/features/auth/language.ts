import * as SecureStore from 'expo-secure-store';
import { isLanguage, type Language } from '../../i18n';

const LANGUAGE_KEY = 'raise-safe-language';

export async function saveLanguage(language: Language) {
  await SecureStore.setItemAsync(LANGUAGE_KEY, language);
}

export async function loadLanguage(): Promise<Language | null> {
  try {
    const value = await SecureStore.getItemAsync(LANGUAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}