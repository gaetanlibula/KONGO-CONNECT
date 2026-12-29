import * as SecureStore from 'expo-secure-store';

const options = {
  keychainAccessible:
    SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};

type Index = {
  version: string;
  count: number;
};

async function readIndex(key: string): Promise<Index | null> {
  const raw = await SecureStore.getItemAsync(key, options);
  if (!raw) return null;

  try {
    const value = JSON.parse(raw);

    if (
      !/^[a-z0-9]+$/.test(value.version) ||
      !Number.isInteger(value.count) ||
      value.count < 1 ||
      value.count > 256
    ) return null;

    return value;
  } catch {
    return null;
  }
}

async function removeParts(key: string, index: Index | null) {
  if (!index) return;

  await Promise.allSettled(
    Array.from({length: index.count}, (_, i) =>
      SecureStore.deleteItemAsync(
        `${key}.${index.version}.${i}`,
        options
      )
    )
  );
}

export const secureStorage = {
  async getItem(key: string) {
    const index = await readIndex(key);
    if (!index) return null;

    const parts = await Promise.all(
      Array.from({length: index.count}, (_, i) =>
        SecureStore.getItemAsync(
          `${key}.${index.version}.${i}`,
          options
        )
      )
    );

    return parts.some(p => p === null)
      ? null
      : parts.join('');
  },

  async setItem(key: string, value: string) {
    const previous = await readIndex(key);

    const version =
      Date.now().toString(36) +
      Math.random().toString(36).slice(2);

    const characters = Array.from(value);
    const parts: string[] = [];

    for (let i = 0; i < characters.length; i += 450) {
      parts.push(characters.slice(i, i + 450).join(''));
    }

    if (!parts.length) parts.push('');

    if (parts.length > 256) {
      throw new Error('Session trop volumineuse');
    }

    const index = {version, count: parts.length};

    try {
      for (let i = 0; i < parts.length; i++) {
        await SecureStore.setItemAsync(
          `${key}.${version}.${i}`,
          parts[i],
          options
        );
      }

      await SecureStore.setItemAsync(
        key,
        JSON.stringify(index),
        options
      );
    } catch (error) {
      await removeParts(key, index);
      throw error;
    }

    await removeParts(key, previous);
  },

  async removeItem(key: string) {
    const index = await readIndex(key);
    await SecureStore.deleteItemAsync(key, options);
    await removeParts(key, index);
  }
};
