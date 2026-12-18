export const writeStorageItem = (
  storage: Storage,
  key: string,
  value: string,
): boolean => {
  storage.removeItem(key);
  try {
    storage.setItem(key, value);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
};
