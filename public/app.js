const byId = id => document.getElementById(id);
const today = easternToday();
const linkedDay = new URLSearchParams(location.search).get('date');
const parsedDay = new Date(linkedDay+'T12:00:00Z');
let selected = /^\d{4}-\d{2}-\d{2}$/.test(linkedDay) && Number.isFinite(+parsedDay) &&
  parsedDay.toISOString().slice(0,10)===linkedDay ? linkedDay : today;
let newsType = '';
const requestedSchedule = new URLSearchParams(location.search).get('schedule');
const initialSport = Object.keys(sports).find(name=>name.toLowerCase()===requestedSchedule);
let standingsOpen = new URLSearchParams(location.search).has('leagues');
let frontPage = !standingsOpen && !initialSport && requestedSchedule!=='all';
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
  document.querySelector('.days').hidden = !newsType;
  byId('dateline').hidden = !newsType;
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
function updateTeams() {
  const sport = byId('sport').value;
  byId('entity').textContent = ['UFC','Boxing'].includes(sport) ? 'Fighter' : 'Team';
  const names = sports[sport].flatMap(row => row.slice(2,4));
  byId('team').replaceChildren(...names.map(option));
}
function showNews() {
  const name = byId('team').value;
  byId('headline').textContent = name+' · '+newsType;
  const article = byId('story');
  article.replaceChildren(element('small','DEMO STORIES','tag'));
  if (selected !== today || newsType === 'Transfer News' && byId('sport').value !== 'Soccer') {
    article.append(element('p','No sample stories for this selection.')); return;
  }
  const title = newsType === 'Transfer News' ? name+' summer transfer watch' : 'Inside training with '+name;
  article.append(element('h2',title),element('p','Sample headline for this edition of Matchday Press.'));
}
byId('sport').append(...Object.keys(sports).map(option));
updateTeams();
byId('sport').onchange = () => { updateTeams(); showNews(); };
byId('team').onchange = showNews;
function openSchedule(scope) {
  standingsOpen=false;
  scheduleScope=scope;
  frontPage=false; newsType=''; byId('menu').open=false; render();
}

document.querySelectorAll('[data-news]').forEach(b => b.onclick = () => { standingsOpen=false; frontPage=false; newsType=b.dataset.news; byId('menu').open=false; render(); });

document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { selected=moveDay(selected,Number(b.dataset.step)); render(); });
byId('date').onchange = event => { if (event.target.value) selected=event.target.value; render(); };
setInterval(() => {
  if (!document.hidden && !standingsOpen && !frontPage && !newsType && selected === easternToday()) render();
},60000);
render();

