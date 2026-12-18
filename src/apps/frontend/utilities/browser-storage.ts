export const replaceStorageItem = (
  storage: Storage,
  key: string,
  value: string,
) => {
  storage.removeItem(key);
  try {
    storage.setItem(key, value);
  } catch (error) {
    console.error(error);
  }
};
