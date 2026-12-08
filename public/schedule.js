let scheduleScope = 'All leagues';
let records = [];
const leagueRows = Object.entries(sports).flatMap(([sport, rows]) => rows.map(([name,code])=>({
  sport,code,name:name==='Main card'?sport:name
})));
function scheduleInit() {
  for (const label of ['All leagues', ...leagueRows.map(row=>row.name)]) {
    const button = element('button',label);
    button.onclick = () => {scheduleScope=label; paintSchedule();};
    byId('league-list').append(button);
  }
  for (const id of ['live-only','on-tv','by-time']) {
    const button = byId(id);
    button.onclick = () => {
      button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
      paintSchedule();
    };
  }
  byId('team-search').oninput = paintSchedule;
  byId('schedule-date').onchange = event => {
    if (event.target.value) {selected=event.target.value;render();}
  };
  if (standingsOpen) return;
  for (const panel of document.querySelectorAll('[data-daily]')) loadDaily(panel);
  loadFeature();
}
function side(name,logo) {
  const node = element('span',name,'team-name');
  if (logo && logo.startsWith('https://')) {
    const img = document.createElement('img');
    img.src=logo; img.alt=''; img.loading='lazy'; img.onerror=()=>img.remove();
    node.prepend(img);
  }
  return node;
}
function fixtureRow(game) {
  const row=element('div',undefined,'fixture');
  const center=element('span',undefined,'fixture-score');
  if (game.state==='in') center.classList.add('in-play');
  if (game.score && game.score!=='vs') center.append(element('strong',game.score));
  center.append(element('small',game.status));
  row.append(side(game.home,game.homeLogo),center,side(game.away,game.awayLogo));
  if (game.broadcasts?.length) row.append(element('small',game.broadcasts.join(' · '),'channel'));
  return row;
}
function paintSchedule() {
  const target=byId('fixtures');
  target.replaceChildren();
  const active=id=>byId(id).getAttribute('aria-pressed')==='true';
  const search=byId('team-search').value.trim().toLowerCase();
  const timed=[];
  for (const button of byId('league-list').children) {
    button.setAttribute('aria-pressed',button.textContent===scheduleScope || (leagueRows.some(r=>r.sport===scheduleScope && r.name===button.textContent)));
  }
  for (const record of records) {
    if (!['All leagues',record.sport,record.name].includes(scheduleScope)) continue;
    const card=element('details',undefined,'league-card');
    card.open=true;
    card.append(element('summary',record.name));
    const games=(record.games || []).filter(g=>(!active('live-only') || g.state==='in') &&
      (!active('on-tv') || g.broadcasts?.length) && [record.name,g.home,g.away].join(' ').toLowerCase().includes(search));
    if (record.error) {
      const retry=element('button','Retry');
      retry.onclick=()=>loadSchedule(selected,++revision);
      card.append(element('p','Schedule feed unavailable.'),retry);
    } else if (!record.games) card.append(element('p','Loading…'));
    else if (active('by-time') && games.length) {
      timed.push(...games.map(game=>({game,name:record.name})));
      continue;
    } else if (games.length) card.append(...games.map(fixtureRow));
    else if (search || active('live-only') || active('on-tv')) continue;
    else card.open=false;
    if (record.note && games.length) card.append(element('p',record.note));
    target.append(card);
  }
  if (timed.length) {
    const list=element('section',undefined,'league-card');
    timed.sort((a,b)=>(a.game.start || 'z').localeCompare(b.game.start || 'z'));
    for (const {game,name} of timed) list.append(element('h3',name),fixtureRow(game));
    target.prepend(list);
  }
  if (!target.childElementCount) target.append(element('p','No listed games match this selection.'));
}
async function loadSchedule(date, version) {
  byId('schedule-date').value=date;
  const today=easternToday();
  byId('day-label').textContent=date===today?'Today':date===moveDay(today,1)?'Tomorrow':
    new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
  records=leagueRows.map(row=>({...row}));
  paintSchedule();
  await Promise.all(records.map(async record=>{
    try {
      const response=await fetch('/api/schedule?'+new URLSearchParams({league:record.code,date}));
      if (!response.ok) throw new Error();
      Object.assign(record,await response.json());
    } catch {record.error=true;}
    if (version===revision) paintSchedule();
  }));
}
async function loadFeature() {
  const lead=document.querySelector('.lead');
  const copy=lead.querySelector('.leadcopy');
  try {
    const response=await fetch('/api/featured');
    if (!response.ok) throw new Error();
    const {game}=await response.json();
    if (!game) {copy.replaceChildren(element('h1','Upcoming matches'),element('p','No featured fixture listed yet.'));return;}
    const date=new Date(game.date);
    const fmt={timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'};
    if(game.timeKnown) Object.assign(fmt,{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    copy.replaceChildren(element('small',game.league+' · Featured match'),element('h1',game.teams.map(t=>t.name).join(' vs ')),
      element('em',date.toLocaleString('en-US',fmt)+(game.timeKnown?'':' · Time TBA')));
    const logos=element('div',undefined,'feature-teams');
    for (const team of game.teams) logos.append(side(team.name,team.logo));
    copy.append(logos);
    if (game.photo) {
      const img=element('img'); const choices=game.photos || [game.photo];
      const credit=element('small',game.photo.credit,'photo-credit');
      const showNext=()=>{
        const photo=choices.shift();
        if (!photo) {img.remove();credit.remove();return;}
        img.alt=photo.caption;
        img.classList.toggle('portrait',!!photo.portrait);
        credit.textContent=photo.credit;
        img.src=photo.url;
      };
      img.onerror=showNext;
      showNext();
      lead.prepend(img); lead.append(credit);
    }
  } catch {
    const retry=element('button','Retry'); retry.onclick=loadFeature;
    copy.replaceChildren(element('h1','Upcoming matches'),element('p','Featured fixture unavailable.'),retry);
  }
}
document.addEventListener('DOMContentLoaded',scheduleInit);

async function loadDaily(panel) {
  const day=easternToday();
  const code=panel.dataset.daily;
  const message=panel.querySelector('p');
  try {
    const response=await fetch('/api/schedule?'+new URLSearchParams({league:code,date:day}));
    if (!response.ok) throw new Error();
    const {games}=await response.json();
    if (games.length) message.textContent='Today';
    else message.remove();
    for (const game of games.slice(0,2)) {
      const item=element('div',undefined,'daily-game');
      item.append(side(game.home,game.homeLogo));
      if (game.away) item.append(side(game.away,game.awayLogo));
      item.append(element('em',[game.score==='vs'?'':game.score,game.status].filter(Boolean).join(' · ')));
      panel.append(item);
    }
  } catch {message.textContent='Schedule feed unavailable.';}
  const sport=leagueRows.find(row=>row.code===code).sport;
  const link=element('button','View '+sport+' schedule ›');
  link.onclick=()=>openSchedule(sport);
  panel.append(link);
}
