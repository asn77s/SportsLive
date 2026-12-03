// UEFA identifies each edition by the year of its final.
const seasons=new Map();
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
function crest(team) {
  if (team?.logoUrl?.startsWith('https://')) return team.logoUrl;
  if (/^[1-9]\d*$/.test(team?.id)) return 'https://img.uefa.com/imgml/TP/teams/logos/70x70/'+team.id+'.png';
}
async function importSeason(year) {
  const games=[];
  const seen=new Set();
  for (let offset=0; ;offset+=100) {
    const url=new URL('https://match.uefa.com/v5/matches');
    url.search=new URLSearchParams({competitionId:'1',seasonYear:String(year),limit:'100',offset:String(offset),order:'ASC'});
    const response=await fetch(url,{signal:AbortSignal.timeout(7000)});
    if (!response.ok) throw new Error('UEFA schedule unavailable');
    const matches=await response.json();
    if (!Array.isArray(matches)) throw new Error('Invalid UEFA schedule');
    const before=seen.size;
    for (const match of matches) {
      if (seen.has(match.id)) continue;
      seen.add(match.id);
      const kick=match.kickOffTime;
      const instant=new Date(kick?.dateTime || '');
      const timed=Number.isFinite(+instant);
      const date=timed?day.format(instant):kick?.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const home=match.homeTeam,away=match.awayTeam;
      games.push({date,home:home?.internationalName || 'TBD',away:away?.internationalName || 'TBD',
        homeLogo:crest(home),awayLogo:crest(away),start:timed?instant.toISOString():undefined,
        status:timed?time.format(instant)+' ET':'Time TBA',score:'vs'});
    }
    if(matches.length<100 || before===seen.size) break;
  }
  return games;
}
module.exports=async function champions(period) {
  const year=Number(period.slice(0,4))+(Number(period.slice(5,7))>=7?1:0);
  let saved=seasons.get(year);
  if (!saved || saved.until<Date.now()) {
    saved={promise:importSeason(year),until:Date.now()+3600000};
    seasons.set(year,saved);
  }
  try {return (await saved.promise).filter(g=>g.date.startsWith(period));}
  catch(error) {saved.until=Math.min(saved.until,Date.now()+60000);throw error;}
};
