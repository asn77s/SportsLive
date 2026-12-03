// Public season exports contain UTC timestamps. Index by Eastern game date
// before filtering so evening games stay on the correct local calendar day.
const champions=require('./champions');
const names = {'eng.1':'epl','esp.1':'la-liga','ger.1':'bundesliga','ita.1':'serie-a','fra.1':'ligue-1',nba:'nba',nfl:'nfl'};
const easternDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const easternTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const cache=new Map();
async function download(league,year) {
  const key=names[league]+'-'+year;
  const saved=cache.get(key);
  if (saved && saved.expires>Date.now()) return saved.promise;
  const promise=(async()=>{
    const response=await fetch('https://fixturedownload.com/feed/json/'+key,{signal:AbortSignal.timeout(7000)});
    if (!response.ok) throw new Error('Season export unavailable');
    const rows=await response.json();
    const days=new Map();
    for (const row of rows) {
      if (!row.DateUtc || !row.HomeTeam || !row.AwayTeam) continue;
      const instant=new Date(row.DateUtc.replace(' ','T'));
      if (!Number.isFinite(+instant)) continue;
      const date=easternDate.format(instant);
      const scored=row.HomeTeamScore!=null && row.AwayTeamScore!=null;
      const game={date,home:row.HomeTeam,away:row.AwayTeam,start:instant.toISOString(),
        score:scored?row.HomeTeamScore+' – '+row.AwayTeamScore:'vs',
        status:easternTime.format(instant)+' ET',state:scored?'listed':'pre'};
      if (!days.has(date)) days.set(date,[]);
      days.get(date).push(game);
    }
    return days;
  })();
  if(cache.size>=50) cache.delete(cache.keys().next().value);
  cache.set(key,{promise,expires:Date.now()+3600000});
  try {return await promise;} catch(error) {
    cache.set(key,{promise:Promise.resolve(new Map()),expires:Date.now()+60000});
    throw error;
  }
}
async function listings(league,period) {
  if (league==='uefa.champions') return champions(period);
  if (!names[league]) return [];
  const year=Number(period.slice(0,4)), month=Number(period.slice(5,7));
  const years=month>=7?[year,year-1]:[year-1,year];
  const sets=await Promise.allSettled(years.map(y=>download(league,y)));
  return sets.flatMap(result=>result.status==='fulfilled'?[...result.value.entries()]
    .filter(([date])=>date.startsWith(period)).flatMap(([,games])=>games):[]);
}
const aliases={bayernmunchen:'bayernmunich',slaviapraha:'slaviaprague',spurs:'tottenhamhotspur',wolves:'wolverhamptonwanderers',manutd:'manchesterunited',mancity:'manchestercity',inter:'internazionale',psg:'parissaintgermain'};
function normalize(name) {
  const cleaned=(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return aliases[cleaned] || cleaned;
}
function sameSide(a,b) {
  const x=normalize(a),y=normalize(b);
  return x && y && (x===y || Math.min(x.length,y.length)>=4 && (x.includes(y)||y.includes(x)));
}
function addImported(games,extras,league) {
  if (league==='uefa.champions' && extras.length) {
    // Keep one row per UEFA match ID, even when both participants are still TBD.
    const officialDates=new Set(extras.map(game=>game.date));
    const rows=extras.map(game=>{
      const live=games.find(g=>g.date===game.date && (sameSide(g.home,game.home) || sameSide(g.away,game.away)) && g.home!=='TBD' && g.away!=='TBD');
      if (!live) return game;
      return {...game,...live,homeLogo:live.homeLogo || game.homeLogo,awayLogo:live.awayLogo || game.awayLogo};
    });
    return rows.concat(games.filter(g=>!officialDates.has(g.date))).sort((a,b)=>(a.start || a.date).localeCompare(b.start || b.date));
  }
  const result=[...games];
  for (const game of extras) {
    const match=result.find(g=>g.date===game.date &&
      (sameSide(g.home,game.home)||sameSide(g.away,game.away)||
       (sameSide(g.home,game.away)&&sameSide(g.away,game.home))));
    if (!match) result.push(game);
    else if (sameSide(match.home,game.home) || sameSide(match.away,game.away)) {
      match.homeLogo ||= game.homeLogo;
      match.awayLogo ||= game.awayLogo;
    }
  }
  return result.sort((a,b)=>(a.start||a.date).localeCompare(b.start||b.date));
}
module.exports={listings,addImported};
