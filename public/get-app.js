// "Install" buttons (Android / iOS) and the "how it works" window, shared by the hub and the walkie-talkie page.
// Not shown inside the Android app itself or inside the computer program.
(() => {
  const APK = 'https://github.com/amachitadze/dropchat/releases/download/android/drop-radio.apk';
  const hub = new URLSearchParams(location.search).get('hub') === '1';
  if (window.DropApp || (parent !== window && !hub)) return;

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const PLAY = svg('<path d="M7 4.5v15l12-7.5z"/>');
  const PHONE = svg('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>');

  const style = document.createElement('style');
  style.textContent = `
.ga-row { display: flex; gap: 10px; justify-content: center; width: 100%; }
.ga-btn { flex: 1; max-width: 220px; min-height: 50px; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 6px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--text); cursor: pointer; text-align: left; line-height: 1.2; font: inherit; }
.ga-btn svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.ga-btn small { display: block; font-size: 11px; color: var(--muted); } .ga-btn b { display: block; font-size: 15px; }
dialog.ga { border: 1px solid var(--line); border-radius: 22px; padding: 0; width: min(440px, calc(100vw - 32px)); max-height: calc(100% - 32px); background: var(--surface); color: var(--text); margin: auto; }
dialog.ga::backdrop { background: rgba(0,0,0,.5); }
.ga-in { display: flex; flex-direction: column; gap: 10px; padding: 20px; font-size: 14.5px; text-align: left; }
.ga-in h2 { font-size: 18px; margin: 0; } .ga-in h3 { font-size: 14.5px; margin: 6px 0 0; }
.ga-in ul, .ga-in ol { margin: 0; padding-left: 20px; } .ga-in li { margin: 3px 0; } .ga-in p { margin: 0; }
.ga-in .muted { color: var(--muted); font-size: 13px; }
.ga-go { display: flex; align-items: center; justify-content: center; min-height: 46px; border-radius: 99px; background: var(--primary); color: var(--on-primary); text-decoration: none; font-weight: 500; }
.ga-close { min-height: 40px; border-radius: 99px; border: 1px solid var(--line); background: none; color: var(--text); font: inherit; cursor: pointer; }`;
  document.head.append(style);

  const TEXT = {
    android: `<h2>Android აპი: „drop რაცია“</h2>
<h3>რას მიიღებ</h3>
<ul><li>რაციის ხმა ისმის ჩაკეტილ ტელეფონზეც და სხვა აპში ყოფნისასაც.</li><li>აპში მხოლოდ რაციაა. ჩატები ვებ აპში რჩება.</li></ul>
<a class="ga-go" href="${APK}" target="_blank" rel="noopener">APK-ის ჩამოტვირთვა</a>
<h3>დაყენება</h3>
<ol><li>გახსენი ჩამოტვირთული ფაილი და დართე ამ წყაროდან დაყენება.</li><li>Play Protect თუ გაგაფრთხილებს, აირჩიე „მაინც დაყენება“ (აპი Play Market-იდან არ არის).</li><li>დართე შეტყობინებები, მიკროფონი და ბატარეის შეზღუდვის მოხსნა.</li><li>ჯგუფი აპში თავიდან დაამატე (QR ან კოდი).</li></ol>
<p class="muted">Xiaomi: აპის პარამეტრებში ჩართე Autostart და Battery saver → No restrictions. ჩაკეტილზე მხოლოდ ისმენ, სალაპარაკოდ აპი უნდა გახსნა.</p>`,
    ios: `<h2>iPhone და iPad</h2>
<h3>დაყენება (ვებ აპი)</h3>
<ol><li>გახსენი <b>app.drop.avma.ge/hub</b> Safari-ში.</li><li>დააჭირე გაზიარების ღილაკს.</li><li>აირჩიე „Add to Home Screen“.</li></ol>
<h3>რას მიიღებ</h3>
<ul><li>drop ცალკე ხატულით, ბრაუზერის ზოლის გარეშე: ჩატებიც და რაციაც.</li><li>ჯგუფები ისმის, სანამ აპი გახსნილია.</li></ul>
<p class="muted">ჩაკეტილ ან დახურულ iPhone-ზე ხმა საიმედოდ არ მოდის. ცალკე iOS აპი ჯერ არ არის.</p>`,
    how: `<h2>როგორ მუშაობს რაცია</h2>
<ol><li>შექმენი ჯგუფი, ან შედი არსებულში QR კოდით ან 12-სიმბოლოიანი კოდით.</li><li>დააჭირე დიდ ღილაკს, არ აუშვა და ილაპარაკე (კომპიუტერზე Space-ითაც). აშვებისას სხვებს შეუძლიათ ლაპარაკი.</li><li>ერთ დროს ერთი ლაპარაკობს, ერთ ჯერზე 1 წუთამდე. მოსაუბრე ნათდება.</li></ol>
<ul><li>ჯგუფში ერთდროულად 10 მოწყობილობამდე.</li><li>ხმა დაშიფრულია და არსად იწერება. ვისაც კოდი აქვს, ჯგუფის წევრია.</li><li>ადმინს (ჯგუფის შემქმნელს) შეუძლია ახალი წევრების დაბლოკვა, დადასტურებით შეშვება, ამოღება და ჯგუფის წაშლა.</li></ul>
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
  }
  window.DropInfo = show;

  for (const box of document.querySelectorAll('[data-get-app]')) {
    box.innerHTML = `<div class="ga-row">
      <button class="ga-btn" type="button" data-ga="android">${PLAY}<span><small>დააყენე აპი</small><b>Android</b></span></button>
      <button class="ga-btn" type="button" data-ga="ios">${PHONE}<span><small>დააყენე აპი</small><b>iPhone / iPad</b></span></button></div>`;
    box.onclick = (e) => { const b = e.target.closest('[data-ga]'); if (b) show(b.dataset.ga); };
  }
  for (const b of document.querySelectorAll('[data-info]')) { b.hidden = false; b.onclick = () => show('how'); }
})();
