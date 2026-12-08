const scoreboard = require('./scoreboard');
// Prominent teams considered for the weekly front-page fixture.
const clubs = {
  'eng.1': ['Arsenal', 'Chelsea', 'Liverpool', 'Manchester City', 'Manchester United', 'Tottenham'],
  'esp.1': ['Real Madrid', 'Barcelona', 'Atlético Madrid'],
  'ita.1': ['Internazionale', 'Juventus', 'AC Milan', 'Napoli'],
  'ger.1': ['Bayern Munich', 'Borussia Dortmund', 'Bayer Leverkusen'],
  nba: ['Boston Celtics','New York Knicks','Los Angeles Lakers','Golden State Warriors','Oklahoma City Thunder'],
  nfl: ['Philadelphia Eagles','Kansas City Chiefs','Buffalo Bills','Dallas Cowboys','San Francisco 49ers'],
  'fra.1': ['Paris Saint-Germain', 'Marseille', 'AS Monaco']
};
const base = 'https://site.api.espn.com/apis/site/v2/sports/';
const feed = code => base+({nba:'basketball',nfl:'football'}[code] || 'soccer')+'/'+code;
let saved;
let loading;
async function json(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(4500)});
  if (!response.ok) throw new Error('ESPN unavailable');
  return response.json();
}
async function choose(today) {
  const start = new Date(today+'T12:00:00Z');
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay()+6)%7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate()+13);
  const compact = day => day.toISOString().slice(0,10).replaceAll('-','');
  const dates = compact(start)+'-'+compact(end);
  const results = await Promise.allSettled(Object.entries(clubs).map(async ([code, names]) => {
    const board = await scoreboard(feed(code).slice(base.length),code,dates);
    return board.events.flatMap(event => {
      const game = event.competitions[0];
      if (game?.status?.type?.state !== 'pre' || Date.parse(event.date)<=Date.now()) return [];
      const teams = game.competitors.map(side=>side.team).filter(Boolean);
      const top = teams.filter(team=>names.some(name=>[team.displayName,team.shortDisplayName,team.name].includes(name)));
      if (!top.length || teams.length!==2) return [];
      return [{code,league:board.leagues?.[0]?.name || code,date:event.date,timeKnown:game.timeValid!==false,
        thisWeek:(Date.parse(event.date)-start.getTime())/86400000<6.5, weight:top.length,
        teams:teams.map(team=>({name:team.displayName,logo:team.logo})), photoTeam:top[0], sources:teams}];
    });
  }));
  if (results.every(r=>r.status==='rejected')) throw new Error('Scoreboards unavailable');
  const games = results.flatMap(r=>r.status==='fulfilled'?r.value:[]);
  games.sort((a,b)=>Number(b.thisWeek)-Number(a.thisWeek)||b.weight-a.weight||Date.parse(a.date)-Date.parse(b.date));
  const game = games[0];
  if (!game) return null;
  const team = game.photoTeam;
  delete game.photoTeam;
  const sources = game.sources;
  delete game.sources;
  const week = Math.floor(start.getTime()/604800000);
  const feeds = await Promise.allSettled(sources.map(t =>
    json(feed(game.code)+'/news?team='+encodeURIComponent(t.id)+'&limit=30')));
  const photos = new Map();
  for (const result of feeds) {
    if (result.status !== 'fulfilled') continue;
    for (const article of result.value.articles || []) {
      for (const img of article.images || []) {
        if (img.type==='video' || !img.url?.startsWith('https://') || !img.caption) continue;
        const ratio = img.width/img.height;
        if (img.width<750 || !(ratio>=1.2 && ratio<=2.1)) continue;
        const matches = sources.filter(t=>[t.displayName,t.shortDisplayName,t.name].some(
          name=>name?.length>3 && img.caption.toLowerCase().includes(name.toLowerCase())));
        if (!matches.length) continue;
        photos.set(img.url.split('?')[0], {url:img.url,caption:img.caption,credit:img.credit || 'ESPN',
          score:matches.length*10 + Math.min(img.width,1600)/1600 - Math.abs(ratio-1.55)});
      }
    }
  }
  const pool = [...photos.values()].sort((a,b)=>b.score-a.score || a.url.localeCompare(b.url)).slice(0,6);
  if (pool.length) {
    game.photos = pool.slice(week%pool.length).concat(pool.slice(0,week%pool.length));
    game.photo = game.photos[0];
  }
  if (!game.photo) {
    try {
      const roster = await json(feed(game.code)+'/teams/'+team.id+'/roster');
      const players = (roster.athletes || []).flatMap(group=>group.items || [group])
        .filter(player=>player.headshot?.href?.startsWith('https://'));
      const player = players[week%players.length];
      if (player) game.photo={portrait:true,url:player.headshot.href,caption:player.displayName+' · '+team.displayName,credit:'ESPN'};
    } catch { /* Keep team crests when a roster has no photo. */ }
  }
  return game;
}
module.exports = async function featured(today) {
  if (saved?.day===today && saved.until>Date.now()) return saved.game;
  if (!loading) loading = choose(today).then(game=>{
    saved={day:today,game,until:Math.min(Date.now()+300000,game?Date.parse(game.date):Infinity)};
    return game;
  }).finally(()=>{loading=null;});
  return loading;
};
