/** The app in a browser, while developing only: see files.web.ts. */
export const readSecret = async (key: string) => sessionStorage.getItem(key);
export const writeSecret = async (key: string, value: string | null) => (value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value));
