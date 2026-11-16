// True in the app build (PUBLIC_APP=1 npm run build:app). Same pages and components as the website;
// the app adds a tab bar, a native-style home screen and offline support.
export const isApp = import.meta.env.PUBLIC_APP === '1';
// The address to share or link to from outside: inside the app pages come from https://localhost or
// capacitor://localhost, which mean nothing to the person receiving a link, so the website's address is used.
export const publicOrigin = () => (isApp ? String(import.meta.env.SITE || 'https://aipolicy.ai').replace(/\/$/, '') : location.origin);
