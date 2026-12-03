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
        teams:teams.map(team=>({name:team.displayName,logo:team.logo})), photoTeam:top[0]}];
    });
  }));
  if (results.every(r=>r.status==='rejected')) throw new Error('Scoreboards unavailable');
  const games = results.flatMap(r=>r.status==='fulfilled'?r.value:[]);
  games.sort((a,b)=>Number(b.thisWeek)-Number(a.thisWeek)||b.weight-a.weight||Date.parse(a.date)-Date.parse(b.date));
  const game = games[0];
  if (!game) return null;
  const team = game.photoTeam;
  delete game.photoTeam;
  try {
    const news = await json(feed(game.code)+'/news?team='+encodeURIComponent(team.id)+'&limit=30');
    const names = [team.displayName,team.shortDisplayName].filter(s=>s && s.length>3);
    for (const article of news.articles || []) {
      const photo = article.images?.find(img=>img.type!=='video' && /^https:\/\//.test(img.url) && names.some(name=>(img.caption || '').toLowerCase().includes(name.toLowerCase())));
      if (photo) {game.photo={url:photo.url,caption:photo.caption,credit:photo.credit || 'ESPN'}; break;}
    }
  } catch { /* The fixture can still display both official team crests. */ }
  if (!game.photo) {
    try {
      const roster = await json(feed(game.code)+'/teams/'+team.id+'/roster');
      const player = (roster.athletes || []).flatMap(group=>group.items || [group])
        .find(player=>player.headshot?.href?.startsWith('https://'));
      if (player) game.photo={url:player.headshot.href,caption:player.displayName+' · '+team.displayName,credit:'ESPN'};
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
