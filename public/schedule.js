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
  if (frontPage) startMatchEdition();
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

function matchHeadline(code, teams) {
  const pair = teams.map(t => t.name.toLowerCase()).join(' / ');
  if (pair.includes('arsenal') && pair.includes('chelsea')) return 'London Derby';
  if (pair.includes('knicks') && pair.includes('celtics')) return 'East Coast Rivals';
  if (pair.includes('eagles') && pair.includes('giants')) return 'Division Showdown';
  return {soccer:'Matchday Preview',nba:'On the Hardwood',nfl:'On the Gridiron'}[code];
}
function matchFace(team) {
  const face = element('div',team.short,'match-face');
  const images = [...team.images];
  if (team.logo) images.push({url:team.logo,kind:'logo',name:team.name});
  const img = document.createElement('img');
  function next() {
    const photo = images.shift();
    if (!photo) {face.replaceChildren(team.short);return;}
    img.dataset.kind = photo.kind;
    img.alt = photo.kind === 'logo' ? team.name + ' crest' : photo.name + ' · ' + team.name;
    img.src = photo.url;
  }
  img.onerror = next;
  face.replaceChildren(img);
  next();
  return face;
}
function matchCover(teams) {
  const cover = element('div',undefined,'match-cover paper-duel');
  const candidates = teams.flatMap(team => team.images.map(photo => ({team, photo})));
  const photos = ['action','portrait'].flatMap(kind => candidates.filter(item => item.photo.kind === kind));
  const img = document.createElement('img');
  img.fetchPriority = 'high';
  function nextPhoto() {
    const item = photos.shift();
    if (!item) {
      img.remove();
      return;
    }
    img.alt = item.photo.name + ' · ' + item.team.name;
    img.dataset.kind = item.photo.kind;
    img.src = item.photo.url;
  }
  img.onerror = nextPhoto;
  cover.append(img);
  nextPhoto();
  return cover;
}
function displayMatch(panel, game) {
  let visual;
  if (panel.dataset.edition === 'soccer') {
    visual = matchCover(game.teams);
  } else {
    visual = element('div',undefined,'match-pair');
    visual.append(...game.teams.map(matchFace));
  }
  const caption = element('div',undefined,'match-caption');
  const time = new Date(game.date);
  const options = {weekday:'short',month:'short',day:'numeric',timeZone:'America/New_York'};
  if (game.timeKnown) Object.assign(options,{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  caption.append(element('div',game.teams.map(t=>t.name).join(' vs '),'match-kicker'),
    element(panel.dataset.edition==='soccer'?'h1':'h2',matchHeadline(panel.dataset.edition,game.teams),'match-title'),
    element('time',game.league+' · '+time.toLocaleString('en-US',options),'match-time'));
  panel.replaceChildren(visual,caption);
}
function startMatchEdition() {
  for (const panel of document.querySelectorAll('[data-edition]')) {
    const section = panel.dataset.edition;
    let current, timer, busy = false;
    function message(text) {
      const status = element('div',undefined,'edition-status');
      status.append(element('b',section==='soccer'?'Soccer':section.toUpperCase()),element('span',text));
      panel.replaceChildren(status);
    }
    async function refresh() {
      if (busy) return;
      clearTimeout(timer);
      busy = true;
      if (current && Date.parse(current.date)<=Date.now()) {current=null;message('Finding the next matchup…');}
      try {
        const response = await fetch('/api/matchups?sport='+section);
        if (!response.ok) throw new Error();
        const {game} = await response.json();
        if (game && Date.parse(game.date)>Date.now()) {
          if (JSON.stringify(current)!==JSON.stringify(game)) displayMatch(panel,game);
          current=game;
        } else {current=null;message('Awaiting the next scheduled matchup');}
      } catch {if (!current) message('Schedule unavailable · retrying shortly');}
      finally {
        busy=false;
        const delay=current ? Math.min(120000,Date.parse(current.date)-Date.now()) : 60000;
        timer=setTimeout(refresh,Math.max(500,delay));
      }
    }
    document.addEventListener('visibilitychange',()=>{if (!document.hidden) refresh();});
    refresh();
  }
}
document.addEventListener('DOMContentLoaded',scheduleInit);
