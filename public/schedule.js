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
const archivePhotos = {
  'Chelsea|Manchester City': {
    url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Chelsea_FC-34_%288837125228%29.jpg/1280px-Chelsea_FC-34_%288837125228%29.jpg',
    alt:'Chelsea defend a Manchester City corner at Yankee Stadium.',
    credit:'May 2013 · thearcticblues',
    source:'https://commons.wikimedia.org/wiki/File:Chelsea_FC-34_(8837125228).jpg',
    license:'https://creativecommons.org/licenses/by/2.0/'
  },
  'Denver Nuggets|Golden State Warriors': {
    url:'https://cdn.nba.com/teams/uploads/sites/1610612743/2026/11/GettyImages-2302165740.jpg',
    alt:'Denver’s Bryce Hopkins attempts a shot against Golden State’s Stephen Curry.',
    credit:'Oct 2026 · Matthew Stockman/Getty Images',
    source:'https://www.nba.com/nuggets/photos/gallery-warriors-at-nuggets-10-26-26'
  },
  'Buffalo Bills|Green Bay Packers': {
    url:'https://static.clubs.nfl.com/image/private/t_new_photo_album_2x/f_auto/packers/wks8gpvj1qvmfoz5mzfm.jpg',
    alt:'Green Bay and Buffalo at Highmark Stadium in 2022.',
    credit:'Oct 2022 · Evan Siegle/Green Bay Packers',
    source:'https://www.packers.com/photos/game-photos-packers-vs-bills-week-8'
  }
};
function matchCover(teams, section) {
  const fallback = {soccer:'paper-duel',nba:'paper-dunk',nfl:'paper-rush'}[section];
  const figure = element('figure',undefined,'match-figure');
  const frame = element('div',undefined,'match-cover '+fallback);
  const credit = element('figcaption',undefined,'photo-credit');
  const key = teams.map(team => team.name).sort().join('|');
  const photos = [archivePhotos[key]].filter(Boolean);
  const candidates = teams.flatMap(team => team.images.map(photo => ({
    ...photo, alt:photo.caption || photo.name+' · '+team.name
  })));
  for (const kind of ['meeting','action','portrait']) photos.push(...candidates.filter(p => p.kind === kind));
  const img = document.createElement('img');
  img.fetchPriority = section === 'soccer' ? 'high' : 'auto';
  function nextPhoto() {
    credit.replaceChildren();
    const photo = photos.shift();
    if (!photo) {img.remove();return;}
    img.alt = photo.alt;
    img.dataset.kind = photo.kind || 'archive';
    img.onload = () => {
      if (!photo.credit) return;
      const link = element('a','Archive · '+photo.credit);
      link.href = photo.source;
      credit.append(link);
      if (photo.license) {
        const license = element('a','CC BY 2.0 · monochrome');
        license.href = photo.license;
        credit.append(' · ',license);
      }
    };
    img.src = photo.url;
  }
  img.onerror = nextPhoto;
  frame.append(img);
  figure.append(frame,credit);
  nextPhoto();
  return figure;
}
function displayMatch(panel, game) {
  const visual = matchCover(game.teams,panel.dataset.edition);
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
