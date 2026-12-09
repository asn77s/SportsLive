const byId = id => document.getElementById(id);
const today = easternToday();
const linkedDay = new URLSearchParams(location.search).get('date');
const parsedDay = new Date(linkedDay+'T12:00:00Z');
let selected = /^\d{4}-\d{2}-\d{2}$/.test(linkedDay) && Number.isFinite(+parsedDay) &&
  parsedDay.toISOString().slice(0,10)===linkedDay ? linkedDay : today;
const newsParam = new URLSearchParams(location.search).get('news');
let newsType = Object.keys(sports).find(name => name.toLowerCase() === newsParam) || '';
const requestedSchedule = new URLSearchParams(location.search).get('schedule');
const initialSport = Object.keys(sports).find(name=>name.toLowerCase()===requestedSchedule);
let standingsOpen = new URLSearchParams(location.search).has('leagues');
let frontPage = !newsType && !standingsOpen && !initialSport && requestedSchedule!=='all';
if (initialSport) scheduleScope=initialSport;

let revision = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function option(value) { return new Option(value,value); }
function drawDates() {
  const strip = byId('date-strip');
  strip.replaceChildren();
  for (let offset=-1; offset<=5; offset++) {
    const date = moveDay(selected,offset);
    const relative = {'-1':'Yesterday',0:'Today',1:'Tomorrow'};
    const difference = Math.round((Date.parse(date)-Date.parse(easternToday()))/86400000);
    const label = relative[difference] || new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
    const btn = element('button',label);
    btn.setAttribute('aria-pressed',date === selected);
    btn.onclick = () => {selected=date; render();};
    strip.append(btn);
  }
}
function render() {
  revision++;
  byId('front').hidden = !frontPage;
  const scheduleOpen = !standingsOpen && !frontPage && !newsType;
  byId('standings').hidden=!standingsOpen;
  for (const [id,on] of [['home-tab',frontPage],['games-tab',scheduleOpen],['leagues-tab',standingsOpen]]) {
    if (on) byId(id).setAttribute('aria-current','page');
    else byId(id).removeAttribute('aria-current');
  }
  byId('schedule').hidden = !scheduleOpen;
  document.body.classList.toggle('scores-view',scheduleOpen);
  document.querySelector('.days').hidden = true;
  byId('dateline').hidden = true;
  if (frontPage || standingsOpen) {
    byId('board').hidden = true;
    byId('press').hidden = true;
    return;
  }
  byId('date').value = selected;
  byId('dateline').textContent = new Date(selected+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})+' · All times Eastern';
  drawDates();
  byId('board').hidden = true;
  byId('press').hidden = !newsType;
  if (newsType) { showNews(); return; }
  loadSchedule(selected,revision);
}
async function showNews() {
  const sport = newsType;
  const request = revision;
  const story = byId('story');
  byId('headline').textContent = sport + ' news';
  byId('sport').value = sport;
  story.replaceChildren(element('p','Loading headlines…'));
  try {
    const response = await fetch('/api/news?sport=' + encodeURIComponent(sport));
    if (!response.ok) throw new Error();
    const {articles} = await response.json();
    if (request !== revision) return;
    const pic = {Soccer:'duel', Basketball:'dunk', Football:'rush', UFC:'mma', Boxing:'boxing'}[sport];
    const rows = articles.map(article => {
      const link = element('a',undefined,'news-item');
      link.href = article.url;
      const visual = element('span',undefined,'news-photo paper-' + pic);
      if (article.image) {
        const img = element('img');
        img.alt = ''; img.loading = 'lazy'; img.onerror = () => img.remove(); img.src = article.image;
        visual.append(img);
      }
      const title = element('div');
      title.append(element('small',article.source),element('h2',article.title));
      link.append(visual,title);
      return link;
    });
    story.replaceChildren(...rows);
  } catch {
    if (request !== revision) return;
    const retry = element('button','Retry headlines');
    retry.onclick = showNews;
    story.replaceChildren(element('p','The news feed is temporarily unavailable.'),retry);
  }
}
byId('sport').append(...Object.keys(sports).map(option));
byId('sport').onchange = () => { location.href = '/?news=' + byId('sport').value.toLowerCase(); };
function openSchedule(scope) {
  standingsOpen=false;
  scheduleScope=scope;
  frontPage=false; newsType=''; byId('menu').open=false; render();
}



document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { selected=moveDay(selected,Number(b.dataset.step)); render(); });
byId('date').onchange = event => { if (event.target.value) selected=event.target.value; render(); };
setInterval(() => {
  if (!document.hidden && !standingsOpen && !frontPage && !newsType && selected === easternToday()) render();
},60000);
render();

