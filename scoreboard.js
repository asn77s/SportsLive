// ESPN exposes the same scoreboard through its site and CDN endpoints.
module.exports = async function scoreboard(path, league, dates) {
  const primary = new URL('https://site.api.espn.com/apis/site/v2/sports/'+path+'/scoreboard');
  primary.search = new URLSearchParams({dates,limit:'200'});
  const backup = new URL('https://cdn.espn.com/core/'+(path.startsWith('soccer/')?'soccer/scoreboard':league+'/scoreboard'));
  backup.search = new URLSearchParams({xhr:'1',dates,limit:'200',league});
  for (const url of [primary,backup]) {
    try {
      const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(6500)});
      if (!response.ok) continue;
      const body=await response.json();
      const board=body.content?.sbData || body.content?.scoreboard || body;
      if (Array.isArray(board.events)) return board;
    } catch { /* Try the alternate scoreboard. */ }
  }
  if (league==='nba') return nbaCalendar(dates);
  throw new Error('Scoreboard unavailable');
};

async function nbaCalendar(dates) {
  const response = await fetch('https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json',
    {signal:AbortSignal.timeout(6500)});
  if (!response.ok) throw new Error('NBA schedule unavailable');
  const {leagueSchedule} = await response.json();
  const [first,last=first] = dates.split('-');
  const events = [];
  const team = (side,homeAway) => ({
    homeAway, score:side.score, team:{
      id:side.teamId, displayName:[side.teamCity,side.teamName].filter(Boolean).join(' '),
      logo:'https://cdn.nba.com/logos/nba/'+Number(side.teamId)+'/primary/L/logo.svg'
    }
  });
  for (const group of leagueSchedule.gameDates) {
    for (const game of group.games) {
      const date = game.gameDateTimeUTC;
      if (!date) continue;
      const day=date.slice(0,10).replaceAll('-','');
      if (day<first || day>last) continue;
      const state=({1:'pre',2:'in',3:'post'})[game.gameStatus];
      const status={type:{state,shortDetail:game.gameStatusText,name:game.gameStatusText}};
      events.push({date,status,competitions:[{date,status,competitors:[
        team(game.homeTeam,'home'),team(game.awayTeam,'away')
      ],broadcasts:[{names:(game.broadcasters?.nationalBroadcasters || []).map(b=>b.broadcasterDisplay).filter(Boolean)}]}]});
    }
  }
  return {events,leagues:[{name:'NBA'}]};
}
