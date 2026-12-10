const {sports}=require('./public/data');
const paths=Object.fromEntries(sports.Soccer.map(([,code])=>[code,'soccer/'+code]));
paths.nba='basketball/nba';
paths.nfl='football/nfl';
module.exports=async function standings(req,res) {
  const code=req.query.league;
  if(typeof code!=='string' || !Object.hasOwn(paths,code)) return res.status(400).json({error:'Unknown league.'});
  try {
    const url=new URL('https://site.api.espn.com/apis/v2/sports/'+paths[code]+'/standings');
    const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error();
    const data=await response.json();
    const groups=[];
    function visit(group) {
      const entries=group.standings?.entries;
      if(entries?.length) {
        const rows=entries.map((entry,index)=>{
          const stats=Object.fromEntries((entry.stats || []).map(s=>[s.name,s.displayValue ?? s.value]));
          return {name:entry.team.displayName,aliases:[entry.team.abbreviation,entry.team.shortDisplayName,entry.team.nickname,entry.team.name].filter(Boolean),logo:entry.team.logos?.[0]?.href,
            rank:Number(stats.rank || stats.playoffSeed) || index+1,
            wins:stats.wins,losses:stats.losses,ties:stats.ties,points:stats.points,
            played:stats.gamesPlayed,diff:stats.pointDifferential ?? stats.pointsDiff,pct:stats.winPercent};
        }).sort((a,b)=>a.rank-b.rank);
        groups.push({name:group.name || data.name || '',rows});
      } else for(const child of group.children || []) visit(child);
    }
    visit(data);
    if (!groups.length) throw new Error();
    res.set('Cache-Control','public, s-maxage=300').json({groups});
  } catch {res.status(502).json({error:'Standings temporarily unavailable.'});}
};
