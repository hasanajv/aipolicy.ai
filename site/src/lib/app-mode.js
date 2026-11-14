// True in the app build (PUBLIC_APP=1 npm run build:app). Same pages and components as the website;
// the app adds a tab bar, a native-style home screen and offline support.
export const isApp = import.meta.env.PUBLIC_APP === '1';
