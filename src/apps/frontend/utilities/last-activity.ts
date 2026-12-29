import constant from "../constants";

export const writeLastActivity = (time = Date.now()): number => {
  try {
    localStorage.setItem(constant.LAST_ACTIVITY_STORAGE_KEY, String(time));
  } catch (error) {
    localStorage.removeItem(constant.LAST_ACTIVITY_STORAGE_KEY);
    console.error(error);
  }
  return time;
};
