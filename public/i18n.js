/* Languages of the program window.
   To add a language: 1) add it to DROP_LANGS, 2) copy the "ka" block in DROP_I18N under the new code and translate the values.
   A missing key falls back to Georgian, so a language can be added gradually. */
window.DROP_LANGS = [
  { code: 'ka', name: 'ქართული' },
  // { code: 'en', name: 'English' },
];
window.DROP_I18N = {
  ka: {
    'home.title': 'როგორ გინდა გადაცემა?',
    'home.sub': 'აირჩიე გზა. ყველაფერი ერთ პროგრამაშია და მეორეზე ნებისმიერ დროს გადახვალ.',
    'net.on': 'ონლაინ', 'net.off': 'ოფლაინ',
    'card.online.title': 'ონლაინ ჩატი',
    'card.secure.title': 'დაშიფრული ონლაინ ჩატი',
    'choose.title': 'რომელი ჩატი გინდა?',
    'choose.open': 'ონლაინ ჩატი', 'choose.open.text': 'ფაილი 200 MB-მდე, ოთახში ჯამში 300 MB. ოთახი 24 საათი ინახება და შეგიძლია დაბრუნდე და გააგრძელო, სანამ მფლობელი არ წაშლის. სერვერზე ღიად ჩანს.',
    'choose.secure': 'დაშიფრული ონლაინ ჩატი', 'choose.secure.text': 'ფაილი 50 MB-მდე. ბოლომდე დაშიფრულია, სერვერი ვერაფერს კითხულობს. ერთჯერადია: არც სერვერზე და არც მოწყობილობაზე არაფერი რჩება.',
    'card.online.text': 'შექმენი ოთახი და გაუგზავნე მეორე მხარეს კოდი ან QR. მუშაობს ინტერნეტით, ტელეფონზეც და კომპიუტერზეც.',
    'card.online.c1': 'ინტერნეტით', 'card.online.c2': '200 MB-მდე', 'card.online.c3': 'ანგარიშის გარეშე',
    'card.online.short': 'კოდით ან QR-ით, ფაილი 200 MB-მდე',
    'card.secure.short': 'ერთჯერადი, კვალის გარეშე',
    'card.radio.short': 'დააჭირე და ილაპარაკე',
    'card.lan.short': 'ინტერნეტის გარეშე, პირდაპირ',
    'card.radio.title': 'რაცია',
    'card.radio.text': 'დიდი ღილაკი: დააჭირე და ილაპარაკე, ჯგუფი ერთდროულად გისმენს. ჯგუფი ინახება, ხმა არსად იწერება.',
    'card.radio.c1': 'დაშიფრული', 'card.radio.c2': '10-მდე', 'card.radio.c3': 'ჩანაწერის გარეშე',
    'card.lan.title': 'ჩატი ერთ Wi-Fi-ზე',
    'card.lan.text': 'ტელეფონი და კომპიუტერი ერთ Wi-Fi-ზე QR-ით პირდაპირ უკავშირდება. ფაილი ინტერნეტში არ გადის, ამიტომ დიდიც სწრაფად მიდის.',
    'card.lan.c1': 'ერთი Wi-Fi', 'card.lan.c2': 'ტელეფონიც', 'card.lan.c3': 'ინტერნეტის გარეშე',
    'hub.sub': 'აირჩიე გზა. ყველაფერი ერთ ფანჯარაში, ტელეფონზეც და კომპიუტერის ბრაუზერშიც.',
    'card.secure.text': 'ბოლომდე დაშიფრული ონლაინ ჩატი: ტექსტი და ფაილი შენს მოწყობილობაზე იშიფრება, სერვერი ვერაფერს კითხულობს. ჩატი ერთჯერადია: დასრულების შემდეგ არსად არაფერი რჩება.',
    'card.secure.c1': 'დაშიფრული', 'card.secure.c2': '50 MB-მდე', 'card.secure.c3': 'ერთჯერადი',
    'hub.local.title': 'დაშიფრული ჩატი კომპიუტერებს შორის',
    'hub.local.text': 'ეს რეჟიმი ლოკალურ სერვერს მოითხოვს, ამიტომ მხოლოდ კომპიუტერის პროგრამაშია (2 GB-მდე, ინტერნეტის გარეშე). დააყენე საინსტალაციო ბმულით.',
    'hub.local.short': 'კომპიუტერის პროგრამაშია',
    'hub.local.btn': 'როგორ დავაყენო',
    'hub.install': 'აპად დაყენება',
    'hub.card.title': 'დააყენე drop აპად',
    'hub.card.text': 'გაიხსნება ცალკე ფანჯრად, ბრაუზერის გარეშე. ყველა ონლაინ გზა ერთ ადგილას და ყოველთვის უახლესი ვერსიით.',
    'hub.card.phone': 'ან დააყენე ტელეფონზე:',
    'hub.card.install': 'დაყენება', 'hub.card.later': 'მოგვიანებით', 'hub.card.ok': 'გასაგებია',
    'hub.ios.1': 'დააჭირე Safari-ში ღილაკს „გაზიარება“ (კვადრატი ზევით მიმართული ისრით).',
    'hub.ios.2': 'ჩამოთვლილში აირჩიე „მთავარ ეკრანზე დამატება“.',
    'hub.ios.3': 'დააჭირე „დამატებას“. drop-ის ხატულა მთავარ ეკრანზე გამოჩნდება.',
    'hub.install.ios': 'Safari-ში დააჭირე „გაზიარებას“ და აირჩიე „მთავარ ეკრანზე დამატება“.',
    'card.nearby.title': 'დაშიფრულ ჩატში კომპიუტერებს შორის',
    'card.nearby.text': 'კომპიუტერები ერთმანეთს თავად პოულობენ, QR-ის გარეშე. გადაცემას მეორე მხარე ადასტურებს, გზაში კი ყველაფერი დაშიფრულია.',
    'card.nearby.c1': 'ავტომატური ძიება', 'card.nearby.c2': '2 GB-მდე', 'card.nearby.c3': 'დაშიფრული',
    'nav.home': 'მთავარი',
    'foot.site': 'drop.avma.ge',
    'foot.version': 'ვერსია',
    'foot.lang': 'ენა',
    'foot.quit': 'გასვლა',
    'quit.done': 'drop გამოირთო',
    'quit.text': 'ფანჯრის დახურვა შეგიძლია. ხელახლა გასახსნელად გამოიყენე drop-ის ხატულა.',
    'net.check': 'ვამოწმებთ ინტერნეტს…',
    'net.wake': 'სერვერს ვაღვიძებთ…',
    'net.wake.text': 'პირველი გახსნა 30–60 წამს გრძელდება. მერე ჩატი თავისით გაიხსნება.',
    'net.none': 'ინტერნეტი არ არის',
    'net.none.text': 'ონლაინ ჩატისთვის ინტერნეტი სჭირდება. დაუკავშირდი ქსელს და სცადე ისევ. ქსელში ფაილის გადასაცემად აირჩიე „ჩატი ერთ Wi-Fi-ზე“ ან „დაშიფრულ ჩატში კომპიუტერებს შორის“: ისინი ინტერნეტის გარეშეც მუშაობს.',
    'net.retry': 'სცადე ისევ',
    'upd.title': 'ახალი ვერსია',
    'upd.notes': 'რა არის ახალი',
    'upd.go': 'განახლება',
    'upd.later': 'მოგვიანებით',
    'upd.busy': 'ვანახლებთ…',
    'upd.busy.text': 'პროგრამა თავად გადაიტვირთება. ფანჯარა არ დახურო.',
    'upd.fail': 'განახლება ვერ მოხერხდა. შეამოწმე ინტერნეტი და სცადე მოგვიანებით.',
    'new.title': 'drop განახლდა',
    'new.ok': 'გასაგებია',
    'toast.open': 'გახსნა',
    'toast.request': '{name} ითხოვს დაკავშირებას',
    'toast.msg': '{name}: ახალი შეტყობინება',
    'toast.file': '{name}-მა ფაილი გამოგიგზავნა: {file}',
    'toast.connected': 'დაკავშირდა: {name}',
    'toast.ended': '{name}-მა ჩატი დაასრულა',
  },
};
(() => {
  const LS = 'drop.lang', has = (c) => window.DROP_LANGS.some((l) => l.code === c);
  let lang = 'ka';
  try { const s = localStorage.getItem(LS); if (s && has(s)) lang = s; } catch {}
  window.dropLang = () => lang;
  window.t = (key, vars) => {
    let s = (window.DROP_I18N[lang] || {})[key] ?? window.DROP_I18N.ka[key] ?? key;
    if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', vars[k]);
    return s;
  };
  window.applyI18n = () => {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = window.t(e.dataset.i18n); });
  };
  window.setLang = (c) => { if (!has(c)) return; lang = c; try { localStorage.setItem(LS, c); } catch {} window.applyI18n(); };
})();
