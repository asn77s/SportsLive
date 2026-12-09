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
async function teamPanel(path, team, eventKey) {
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
  for (const article of news?.articles || []) {
    for (const image of article.images || []) {
      const caption = normalize(image.caption || '');
      const player = players.find(p => caption.startsWith(normalize(p.displayName) + ' '));
      if (player && image.width >= 900 && image.height >= 450 && image.url?.startsWith('https://') && !actions.some(i => i.url === image.url)) {
        actions.push({url:image.url, name:player.displayName, kind:'action'});
      }
    }
  }
  const seed = hash(eventKey + ':' + team.id);
  if (actions.length) panel.images.push(actions[seed % actions.length]);
  if (portraits.length) {
    const player = portraits[seed % portraits.length];
    panel.images.push({url:player.headshot.href, name:player.displayName, kind:'portrait'});
  }
  return panel;
}
async function edition(section) {
  const now = Date.now();
  const stamp = t => new Date(t).toISOString().slice(0,10).replaceAll('-','');
  const range = stamp(now-86400000) + '-' + stamp(now+21*86400000);
  const boards = await Promise.allSettled(sections[section].map(async path => {
    const result = await scoreboard(path, path.split('/')[1], range);
    return result.events.flatMap(event => {
      const contest = event.competitions?.[0];
      const status = (contest?.status || event.status)?.type;
      const date = contest?.date || event.date;
      const sides = (contest?.competitors || []).map(c => c.team).filter(t => t?.displayName && !/^(tbd|to be determined)$/i.test(t.displayName));
      if (status?.state !== 'pre' || /cancel|postpone|suspend/i.test(status.name+' '+status.shortDetail) || !(Date.parse(date)>Date.now()) || sides.length!==2) return [];
      return [{path, date, timeKnown:contest.timeValid!==false, league:result.leagues?.[0]?.name || section.toUpperCase(), sides, id:String(event.id || [date,...sides.map(t=>t.displayName)].join('/'))}];
    });
  }));
  if (boards.every(b => b.status==='rejected')) throw new Error('Schedule unavailable');
  const game = boards.flatMap(b => b.status==='fulfilled'?b.value:[]).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))[0];
  if (!game) return null;
  const teams = await Promise.all(game.sides.map(t=>teamPanel(game.path,t,game.id)));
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
