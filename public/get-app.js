// "Install" buttons (Android / iOS) and the "how it works" window, shared by the hub and the walkie-talkie page.
// Not shown inside the Android app itself or inside the computer program.
(() => {
  const APK = 'https://github.com/amachitadze/dropchat/releases/download/android/drop.apk';
  const hub = new URLSearchParams(location.search).get('hub') === '1';
  const noInstall = !!window.DropApp || (parent !== window && !hub);

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const PLAY = svg('<path d="M7 4.5v15l12-7.5z"/>');
  const PHONE = svg('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>');

  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const computer = !ios && !/Android|Mobile/.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const PAGE = 'https://app.drop.avma.ge/hub';
  const qrLib = () => window.DropQR ? Promise.resolve() : new Promise((ok, no) => { const x = document.createElement('script'); x.src = '/vendor/qrcode.js'; x.onload = ok; x.onerror = no; document.head.append(x); });

  const style = document.createElement('style');
  style.textContent = `
.foot:has(.get) { flex-wrap: wrap; row-gap: 8px; }
.foot .get { width: auto; margin: 0; padding: 0; }
.foot .get .ga-row { width: auto; gap: 8px; }
.foot .get .ga-btn { flex: none; min-height: 36px; height: 36px; padding: 0 14px; gap: 8px; border-radius: 99px; color: var(--text); }
.foot .get .ga-btn svg { width: 16px; height: 16px; } .foot .get .ga-btn small { display: none; } .foot .get .ga-btn b { font-size: 13px; }
.ga-row { display: flex; gap: 10px; justify-content: center; width: 100%; }
.ga-btn { flex: 1; max-width: 220px; min-height: 52px; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--text); text-decoration: none; cursor: pointer; text-align: left; line-height: 1.2; font: inherit; }
.ga-btn svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.ga-btn small { display: block; font-size: 11px; color: var(--muted); } .ga-btn b { display: block; font-size: 15px; }
dialog.ga { border: 1px solid var(--line); border-radius: 22px; padding: 0; width: min(440px, calc(100vw - 32px)); max-height: calc(100% - 32px); background: var(--surface); color: var(--text); margin: auto; }
dialog.ga::backdrop { background: rgba(0,0,0,.5); }
.ga-in { display: flex; flex-direction: column; gap: 10px; padding: 20px; font-size: 14.5px; text-align: left; }
.ga-in h2 { font-size: 18px; margin: 0; } .ga-in h3 { font-size: 14.5px; margin: 6px 0 0; }
.ga-in ul, .ga-in ol { margin: 0; padding-left: 20px; } .ga-in li { margin: 3px 0; } .ga-in p { margin: 0; }
.ga-in .muted { color: var(--muted); font-size: 13px; }
.ga-go { display: flex; align-items: center; justify-content: center; min-height: 46px; border-radius: 99px; background: var(--primary); color: var(--on-primary); text-decoration: none; font-weight: 500; }
.ga-qr { align-self: center; width: 180px; height: 180px; background: #fff; padding: 10px; border-radius: 14px; } .ga-qr svg { width: 100%; height: 100%; display: block; }
.ga-opt { display: block; text-align: left; padding: 13px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); color: var(--text); font: inherit; text-decoration: none; cursor: pointer; } .ga-opt b { display: block; font-size: 15.5px; } .ga-opt span { display: block; color: var(--muted); font-size: 13px; line-height: 1.45; }
.ga-close { min-height: 40px; border-radius: 99px; border: 1px solid var(--line); background: none; color: var(--text); font: inherit; cursor: pointer; }`;
  document.head.append(style);

  const TEXT = {
    android: `<h2>Android აპი: drop</h2>
<h3>რას მიიღებ</h3>
<ul><li>ყველა ჩატი და რაცია ერთ აპში.</li><li>რაციის ხმა ისმის ჩაკეტილ ტელეფონზეც და სხვა აპში ყოფნისასაც.</li></ul>
<a class="ga-go" href="${APK}" target="_blank" rel="noopener">APK-ის ჩამოტვირთვა</a>
<h3>დაყენება</h3>
<ol><li>გახსენი ჩამოტვირთული ფაილი და დართე ამ წყაროდან დაყენება.</li><li>Play Protect თუ გაგაფრთხილებს, აირჩიე „მაინც დაყენება“ (აპი Play Market-იდან არ არის).</li><li>დართე შეტყობინებები, მიკროფონი და ბატარეის შეზღუდვის მოხსნა.</li><li>აპში დაამატე ჯგუფები (QR ან კოდი).</li></ol>
<p>რაციის <b>ვიჯეტი</b>: მთავარ ეკრანზე ხანგრძლივად დააჭირე → ვიჯეტები → drop, აირჩიე ჯგუფი. დააჭირე სალაპარაკოდ, კიდევ ერთხელ, რომ დაასრულო.</p>
<p>ახალი ვერსიის გამოსვლისას აპი თვითონ შემოგთავაზებს განახლებას.</p>
<p class="muted">Xiaomi: აპის პარამეტრებში ჩართე Autostart და Battery saver → No restrictions. სალაპარაკოდ გახსენი აპი ან გამოიყენე ვიჯეტი.</p>`,
    ios: `<h2>iPhone და iPad</h2>
<h3>დაყენება (ვებ აპი)</h3>
<ol><li>გახსენი <b>app.drop.avma.ge/hub</b> Safari-ში.</li><li>დააჭირე გაზიარების ღილაკს.</li><li>აირჩიე „Add to Home Screen“.</li></ol>
<h3>რას მიიღებ</h3>
<ul><li>drop ცალკე ხატულით, ბრაუზერის ზოლის გარეშე: ჩატებიც და რაციაც.</li><li>ჯგუფები ისმის, სანამ აპი გახსნილია.</li></ul>
<p class="muted">ჩაკეტილ ან დახურულ iPhone-ზე ხმა საიმედოდ არ მოდის. ცალკე iOS აპი ჯერ არ არის.</p>`,
    how: `<h2>როგორ მუშაობს რაცია</h2>
<ol><li>შექმენი ჯგუფი, ან შედი არსებულში QR კოდით ან 12-სიმბოლოიანი კოდით.</li><li>დააჭირე დიდ ღილაკს, არ აუშვა და ილაპარაკე (კომპიუტერზე Space-ითაც). აშვებისას სხვებს შეუძლიათ ლაპარაკი.</li><li>ერთ დროს ერთი ლაპარაკობს, ერთ ჯერზე 1 წუთამდე. მოსაუბრე ნათდება.</li></ol>
<ul><li>ჯგუფში ერთდროულად 10 მოწყობილობამდე.</li><li>ხმა დაშიფრულია. ვისაც კოდი აქვს, ჯგუფის წევრია.</li><li>თუ აპი გახსნილი არ გაქვს ან ჩუმი რეჟიმია, თითო წევრის ბოლო ჩანაწერი შენს მოწყობილობაზე ინახება: იშლება მოსმენის შემდეგ ან 24 საათში. მოლაპარაკე ხედავს, ვინ არ უსმენს და ვინ არის ოფლაინ.</li><li>ადმინს (ჯგუფის შემქმნელს) შეუძლია ახალი წევრების დაბლოკვა, დადასტურებით შეშვება, ამოღება და ჯგუფის წაშლა.</li></ul>
<h3>სად ისმის</h3>
<ul><li><b>ვებ აპი:</b> სანამ გახსნილია; ჩაკეცილი ან ჩაკეტილი, სანამ ტელეფონი ბრაუზერს არ დააძინებს.</li><li><b>Android აპი:</b> ჩაკეტილ ტელეფონზეც.</li></ul>`,
  };

  let dlg;
  function show(what) {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'ga';
      dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.ga-close')) dlg.close(); });
      document.body.append(dlg);
    }
    dlg.innerHTML = `<div class="ga-in">${TEXT[what]}<button class="ga-close" type="button">დახურვა</button></div>`;
    dlg.showModal(); dlg.scrollTop = 0;
    if (computer && what !== 'how') {
      const box = document.createElement('div'); box.className = 'ga-qr';
      const tip = document.createElement('p'); tip.className = 'muted'; tip.textContent = what === 'ios' ? 'დაასკანერე iPhone-ის კამერით და Safari-ში მიჰყევი ნაბიჯებს.' : 'დაასკანერე Android ტელეფონით, APK პირდაპირ ტელეფონზე ჩამოიტვირთება.';
      qrLib().then(async () => { box.innerHTML = await window.DropQR.svg(what === 'ios' ? PAGE : APK); dlg.querySelector('h2').after(box, tip); }).catch(() => {});
    }
  }
  window.DropInfo = show;

  // "install": which drop? Only the ways that work on this device are listed.
  window.DropChoose = (installWebApp) => {
    if (ios) return show('ios');
    show('how'); // makes the window; its content is replaced below
    const opt = (tag, what, title, text) => `<${tag} class="ga-opt" data-pick="${what}"${tag === 'a' ? ` href="${APK}" rel="noopener"` : ' type="button"'}><b>${title}</b><span>${text}</span></${tag}>`;
    const web = opt('button', 'web', computer ? 'ამ კომპიუტერზე' : 'მსუბუქი ვერსია', 'საიტი ცალკე ფანჯრად, საკუთარი ხატულით. არაფერი ჩამოიტვირთება. რაცია ისმის, სანამ გახსნილია.');
    const android = opt(computer ? 'button' : 'a', 'android', 'Android აპი', 'სრული ვერსია (APK ფაილი). რაცია ჩაკეტილ ტელეფონზეც ისმის, აქვს ვიჯეტი.');
    const iphone = opt('button', 'ios', 'iPhone / iPad', 'Safari-დან მთავარ ეკრანზე დამატება. ცალკე iOS აპი ჯერ არ არის.');
    dlg.innerHTML = `<div class="ga-in"><h2>სად და როგორ დავაყენო?</h2>${computer ? web + android + iphone : android + web}<button class="ga-close" type="button">დახურვა</button></div>`;
    for (const b of dlg.querySelectorAll('[data-pick]')) b.onclick = () => {
      const what = b.dataset.pick;
      dlg.close();
      if (what === 'web') installWebApp(); else show(what);
    };
  };

  for (const box of noInstall ? [] : document.querySelectorAll('[data-get-app]')) {
    if (ios && installed) continue;
    box.innerHTML = `<div class="ga-row">
      <a class="ga-btn" data-ga="android" href="${APK}" rel="noopener">${PLAY}<span><small>drop app</small><b>Android</b></span></a>
      <button class="ga-btn" type="button" data-ga="ios">${PHONE}<span><small>drop app</small><b>iPhone / iPad</b></span></button></div>`;
    // on a computer the buttons sit quietly in the footer, however narrow the window is
    const foot = document.querySelector('.foot');
    if (computer && foot) foot.querySelector('a').after(box);
    box.onclick = (e) => {
      const b = e.target.closest('[data-ga]'); if (!b) return;
      if (computer && b.dataset.ga === 'android') e.preventDefault(); // nothing to install an APK on here
      show(b.dataset.ga);
    };
  }
  for (const b of document.querySelectorAll('[data-info]')) { b.hidden = false; b.onclick = () => show('how'); }
})();
