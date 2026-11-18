// ISO 639-1 language codes with the language's own name (its endonym), a static list kept in the repository: adding a
// language to a study is validated against it, and nothing is looked up from an outside service.
// Kept free of server-only imports so the admin demo and the site can use it too.

/** code → name in that language. The six languages the respondent runner has built-in interface strings for come first. */
export const ISO_639_1: Record<string, string> = {
  en: 'English', de: 'Deutsch', fr: 'Français', it: 'Italiano', sv: 'Svenska', et: 'Eesti',
  aa: 'Afaraf', ab: 'Аҧсуа', ae: 'Avesta', af: 'Afrikaans', ak: 'Akan', am: 'አማርኛ', an: 'Aragonés', ar: 'العربية', as: 'অসমীয়া', av: 'Авар',
  ay: 'Aymar aru', az: 'Azərbaycan dili', ba: 'Башҡорт', be: 'Беларуская', bg: 'Български', bh: 'भोजपुरी', bi: 'Bislama', bm: 'Bamanankan', bn: 'বাংলা', bo: 'བོད་ཡིག',
  br: 'Brezhoneg', bs: 'Bosanski', ca: 'Català', ce: 'Нохчийн', ch: 'Chamoru', co: 'Corsu', cr: 'ᓀᐦᐃᔭᐍᐏᐣ', cs: 'Čeština', cu: 'Словѣньскъ', cv: 'Чӑваш',
  cy: 'Cymraeg', da: 'Dansk', dv: 'ދިވެހި', dz: 'རྫོང་ཁ', ee: 'Eʋegbe', el: 'Ελληνικά', eo: 'Esperanto', es: 'Español', eu: 'Euskara', fa: 'فارسی',
  ff: 'Fulfulde', fi: 'Suomi', fj: 'Vosa Vakaviti', fo: 'Føroyskt', fy: 'Frysk', ga: 'Gaeilge', gd: 'Gàidhlig', gl: 'Galego', gn: "Avañe'ẽ", gu: 'ગુજરાતી',
  gv: 'Gaelg', ha: 'Hausa', he: 'עברית', hi: 'हिन्दी', ho: 'Hiri Motu', hr: 'Hrvatski', ht: 'Kreyòl ayisyen', hu: 'Magyar', hy: 'Հայերեն', hz: 'Otjiherero',
  ia: 'Interlingua', id: 'Bahasa Indonesia', ie: 'Interlingue', ig: 'Asụsụ Igbo', ii: 'ꆈꌠ꒿', ik: 'Iñupiaq', io: 'Ido', is: 'Íslenska', iu: 'ᐃᓄᒃᑎᑐᑦ', ja: '日本語',
  jv: 'Basa Jawa', ka: 'ქართული', kg: 'Kikongo', ki: 'Gĩkũyũ', kj: 'Kuanyama', kk: 'Қазақ тілі', kl: 'Kalaallisut', km: 'ខ្មែរ', kn: 'ಕನ್ನಡ', ko: '한국어',
  kr: 'Kanuri', ks: 'कश्मीरी', ku: 'Kurdî', kv: 'Коми', kw: 'Kernewek', ky: 'Кыргызча', la: 'Latina', lb: 'Lëtzebuergesch', lg: 'Luganda', li: 'Limburgs',
  ln: 'Lingála', lo: 'ລາວ', lt: 'Lietuvių', lu: 'Tshiluba', lv: 'Latviešu', mg: 'Malagasy', mh: 'Kajin M̧ajeļ', mi: 'Te reo Māori', mk: 'Македонски', ml: 'മലയാളം',
  mn: 'Монгол', mr: 'मराठी', ms: 'Bahasa Melayu', mt: 'Malti', my: 'မြန်မာ', na: 'Dorerin Naoero', nb: 'Norsk bokmål', nd: 'isiNdebele', ne: 'नेपाली', ng: 'Owambo',
  nl: 'Nederlands', nn: 'Norsk nynorsk', no: 'Norsk', nr: 'isiNdebele (South)', nv: 'Diné bizaad', ny: 'Chichewa', oc: 'Occitan', oj: 'ᐊᓂᔑᓈᐯᒧᐎᓐ', om: 'Afaan Oromoo', or: 'ଓଡ଼ିଆ',
  os: 'Ирон', pa: 'ਪੰਜਾਬੀ', pi: 'पाऴि', pl: 'Polski', ps: 'پښتو', pt: 'Português', qu: 'Runa Simi', rm: 'Rumantsch', rn: 'Ikirundi', ro: 'Română',
  ru: 'Русский', rw: 'Ikinyarwanda', sa: 'संस्कृतम्', sc: 'Sardu', sd: 'सिन्धी', se: 'Davvisámegiella', sg: 'Sängö', si: 'සිංහල', sk: 'Slovenčina', sl: 'Slovenščina',
  sm: "Gagana fa'a Samoa", sn: 'chiShona', so: 'Soomaaliga', sq: 'Shqip', sr: 'Српски', ss: 'SiSwati', st: 'Sesotho', su: 'Basa Sunda', sw: 'Kiswahili', ta: 'தமிழ்',
  te: 'తెలుగు', tg: 'Тоҷикӣ', th: 'ไทย', ti: 'ትግርኛ', tk: 'Türkmençe', tl: 'Tagalog', tn: 'Setswana', to: 'Faka Tonga', tr: 'Türkçe', ts: 'Xitsonga',
  tt: 'Татар', tw: 'Twi', ty: 'Reo Tahiti', ug: 'ئۇيغۇرچە', uk: 'Українська', ur: 'اردو', uz: 'Oʻzbek', ve: 'Tshivenḓa', vi: 'Tiếng Việt', vo: 'Volapük',
  wa: 'Walon', wo: 'Wolof', xh: 'isiXhosa', yi: 'ייִדיש', yo: 'Yorùbá', za: 'Saɯ cueŋƅ', zh: '中文', zu: 'isiZulu',
};
/** Languages written right to left: the runner sets dir="rtl" for these (owner request, 18 Nov 2026: ar, he, fa, ur). */
export const RTL_LANGS = ['ar', 'he', 'fa', 'ur'] as const;
export const isIsoLanguage = (x: unknown): x is string => typeof x === 'string' && Object.prototype.hasOwnProperty.call(ISO_639_1, x);
export const languageName = (code: string) => ISO_639_1[code] ?? code;
export const textDirection = (code: string): 'rtl' | 'ltr' => ((RTL_LANGS as readonly string[]).includes(code) ? 'rtl' : 'ltr');
