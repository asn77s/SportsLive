const scoreboard = require('./scoreboard');

const sections = {
  soccer: ['soccer/eng.1', 'soccer/uefa.champions', 'soccer/esp.1', 'soccer/ita.1', 'soccer/ger.1', 'soccer/fra.1'],
  nba: ['basketball/nba'],
  nfl: ['football/nfl']
};
const base = 'https://site.api.espn.com/apis/site/v2/sports/';
const cached = new Map();
const pending = new Map();

function hash(value) {
  return Array.from(value).reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 0);
}
async function json(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(3500)});
  if (!response.ok) throw new Error('Photo feed unavailable');
  return response.json();
}
async function teamPanel(path, team, eventKey, opponent) {
  const panel = {name:team.displayName, short:team.shortDisplayName || team.name || team.displayName, logo:team.logo, images:[]};
  if (!team.id || !/^\d+$/.test(String(team.id))) return panel;
  const [roster, news] = await Promise.all([
    json(base + path + '/teams/' + team.id + '/roster').catch(() => null),
    json(base + path + '/news?team=' + team.id + '&limit=20').catch(() => null)
  ]);
  const players = (roster?.athletes || []).flatMap(group => group.items || [group]).filter(p => p.displayName);
  const portraits = players.filter(p => p.headshot?.href?.startsWith('https://'));
  // Accept action shots only when the caption identifies a current roster member as its subject.
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const actions = [];
  const aliases = side => [side.displayName,side.shortDisplayName,side.name].filter(n => n && n.length > 3);
  function mentions(caption, side) {
    const words = ' '+caption.replace(/[^a-z0-9]+/g,' ')+' ';
    return aliases(side).some(name => words.includes(' '+normalize(name).replace(/[^a-z0-9]+/g,' ').trim()+' '));
  }
  let meeting;
  for (const article of news?.articles || []) {
    for (const image of article.images || []) {
      const caption = normalize(image.caption || '');
      if (!meeting && image.width >= 900 && image.height >= 450 && image.url?.startsWith('https://') &&
          mentions(caption,team) && mentions(caption,opponent) &&
          /against|defend|tackle|guard|challenge|battl|shoot|block|driv|contest/.test(caption) &&
          !/preview|montage|collage|illustration|composite|warm.?up/.test(caption)) {
        meeting = {url:image.url,caption:image.caption,kind:'meeting'};
      }
      const player = players.find(p => caption.includes(normalize(p.displayName)));
      if (player && image.width >= 900 && image.height >= 450 && image.url?.startsWith('https://') && !actions.some(i => i.url === image.url)) {
        actions.push({url:image.url, name:player.displayName, kind:'action'});
      }
    }
  }
  const seed = hash(eventKey + ':' + team.id);
  if (meeting) panel.images.push(meeting);
  if (actions.length) panel.images.push(actions[seed % actions.length]);
  if (portraits.length) {
    const player = portraits[seed % portraits.length];
    panel.images.push({url:player.headshot.href, name:player.displayName, kind:'portrait'});
  }
  return panel;
}
const rivalries = [
  ['real madrid','barcelona'],['arsenal','tottenham'],['arsenal','chelsea'],['liverpool','manchester united'],['manchester city','manchester united'],['internazionale','ac milan'],['bayern','dortmund'],
  ['celtics','lakers'],['celtics','knicks'],['knicks','pacers'],['lakers','warriors'],
  ['packers','bears'],['steelers','ravens'],['eagles','cowboys'],['eagles','giants'],['chiefs','bills'],['patriots','jets'],['49ers','seahawks']
];
const prominent = /arsenal|liverpool|chelsea|manchester|real madrid|barcelona|bayern|dortmund|juventus|paris saint|milan|celtics|knicks|warriors|lakers|thunder|nuggets|cavaliers|chiefs|bills|eagles|cowboys|ravens|packers|49ers/i;
function coverage(contest) {
  const records = contest.competitors.map(c=>(c.records || []).find(r=>r.type==='total'||r.name==='overall')?.summary || '');
  const form = records.map(s=>{
    const [w,l] = s.split('-').map(Number);
    return w+l>0 ? w/(w+l) : 0;
  });
  const broadcast = (contest.broadcasts || []).some(b=>b.market==='national' || (b.names || []).some(n=>/^(ABC|NBC|ESPN|TNT|Prime Video|Amazon Prime Video)$/i.test(n)));
  return Math.min(...form)*3 + Number(broadcast)*2;
}
function weeklyPick(games) {
  const now=Date.now();
  const score=g=>{
    const names=g.sides.map(t=>t.displayName.toLowerCase());
    const rivalry=rivalries.some(([a,b])=>(names[0].includes(a)&&names[1].includes(b))||(names[0].includes(b)&&names[1].includes(a)));
    return Number(rivalry)*10 + names.filter(n=>prominent.test(n)).length*2 + (g.coverage || 0);
  };
  return games.filter(g=>Date.parse(g.date)>now && Date.parse(g.date)<=now+7*86400000)
    .sort((a,b)=>score(b)-score(a) || Date.parse(a.date)-Date.parse(b.date))[0];
}
async function nextTeamGame(path, section) {
  const data = await json(base + path + '/teams?limit=100');
  const teams = (data.sports?.[0]?.leagues?.[0]?.teams || []).map(row => row.team);
  const resolve = name => teams.find(t => [t.displayName,t.shortDisplayName,t.name,t.abbreviation].some(n=>n && n.toLowerCase()===name.toLowerCase()));
  const periods = [...new Set([0,21,46].map(days=>new Date(Date.now()+days*86400000).toISOString().slice(0,7)))];
  const {listings} = require('./season');
  const imports = await Promise.all(periods.map(period=>listings(section,period)));
  const games = imports.flat().filter(g=>g.state==='pre' && Date.parse(g.start)>Date.now()).map(g=>({
    id:[section,g.start,g.home,g.away].join('/'),path,date:g.start,timeKnown:true,league:section.toUpperCase(),
    sides:[resolve(g.home),resolve(g.away)]
  })).filter(g=>g.sides.every(Boolean));
  if (!weeklyPick(games)) {
    // Individual club schedules also cover games omitted from the league-wide scoreboard.
    const results = await Promise.allSettled(teams.map(async team => {
      const schedule = await json(base+path+'/teams/'+team.id+'/schedule');
      return (schedule.events || []).flatMap(e=>{
        const c=e.competitions?.[0];
        const status=(c?.status || e.status)?.type;
        if (!c || !status || status.state!=='pre' || /postpon|cancel|suspend/i.test(status.name+' '+status.detail) || !(Date.parse(e.date)>Date.now())) return [];
        const sides=c.competitors.map(side=>teams.find(t=>String(t.id)===String(side.team?.id)));
        return sides.length===2 && sides.every(Boolean) ? [{id:e.id,path,date:e.date,coverage:coverage(c),timeKnown:c.timeValid!==false,league:section.toUpperCase(),sides}] : [];
      });
    }));
    for (const result of results) if (result.status==='fulfilled') games.push(...result.value);
  }
  return weeklyPick(games);
}
async function edition(section) {
  const now = Date.now();
  const stamp = t => new Date(t).toISOString().slice(0,10).replaceAll('-','');
  const range = stamp(now-86400000) + '-' + stamp(now+7*86400000);
  const boards = await Promise.allSettled(sections[section].map(async path => {
    const result = await scoreboard(path, path.split('/')[1], range);
    return result.events.flatMap(event => {
      const contest = event.competitions?.[0];
      const status = (contest?.status || event.status)?.type;
      const date = contest?.date || event.date;
      const sides = (contest?.competitors || []).map(c => c.team).filter(t => t?.displayName && !/^(tbd|to be determined)$/i.test(t.displayName));
      if (status?.state !== 'pre' || /cancel|postpone|suspend/i.test(status.name+' '+status.shortDetail) || !(Date.parse(date)>Date.now()) || sides.length!==2) return [];
      return [{path, date, coverage:coverage(contest), timeKnown:contest.timeValid!==false, league:result.leagues?.[0]?.name || section.toUpperCase(), sides, id:String(event.id || [date,...sides.map(t=>t.displayName)].join('/'))}];
    });
  }));
  if (section==='soccer' && boards.every(b => b.status==='rejected')) throw new Error('Schedule unavailable');
  let game = weeklyPick(boards.flatMap(b => b.status==='fulfilled'?b.value:[]));
  if (!game && section!=='soccer') game = await nextTeamGame(sections[section][0],section);
  if (!game) return null;
  const teams = await Promise.all(game.sides.map((team,i)=>teamPanel(game.path,team,game.id,game.sides[1-i])));
  return {id:game.id, league:game.league, date:game.date, timeKnown:game.timeKnown, teams};
}
module.exports = async function matchups(req,res) {
  const section = req.query.sport;
  if (!Object.hasOwn(sections,section)) return res.status(400).json({error:'Unknown section'});
  try {
    let entry = cached.get(section);
    if (!entry || entry.until <= Date.now()) {
      if (!pending.has(section)) pending.set(section,edition(section).then(game=>{
        const value = {game, until:Math.min(Date.now()+120000,game ? Date.parse(game.date) : Infinity)};
        cached.set(section,value);
        return value;
      }).finally(()=>pending.delete(section)));
      entry = await pending.get(section);
    }
    res.set('Cache-Control','no-store').json({game:entry.game});
  } catch { res.status(503).json({error:'Schedule temporarily unavailable'}); }
};
