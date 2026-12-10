const express = require('express');
const path = require('node:path');
const {sports} = require('./public/data');
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const leagues = new Set(sports.Soccer.map(row => row[1]));
const feeds = new Map([...leagues].map(code => [code, 'soccer/'+code]));
feeds.set('nba', 'basketball/nba');
feeds.set('nfl', 'football/nfl');
feeds.set('ufc', 'mma/ufc');
const cache = new Map();
const easternDay = new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const easternTime = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const featured = require('./featured');
const scoreboard = require('./scoreboard');
const {listings,addImported}=require('./season');
app.get('/api/team-crests',async (req,res)=>{
  const league=req.query.league;
  if (!feeds.has(league) || league==='ufc') return res.status(400).json({error:'Unknown team league'});
  try {
    const response=await fetch('https://site.api.espn.com/apis/site/v2/sports/'+feeds.get(league)+'/teams?limit=500',{signal:AbortSignal.timeout(6000)});
    if (!response.ok) throw new Error();
    const data=await response.json();
    const teams=(data.sports?.[0]?.leagues?.[0]?.teams || []).map(({team})=>({
      names:[team.displayName,team.shortDisplayName,team.name,team.abbreviation,team.nickname].filter(Boolean),
      logos:(team.logos || []).map(logo=>logo.href).filter(url=>url?.startsWith('https://'))
    })).filter(team=>team.logos.length);
    if (!teams.length) throw new Error();
    res.set('Cache-Control','public, max-age=3600, s-maxage=86400').json(teams);
  } catch {res.status(503).json({error:'Team directory unavailable'});}
});
app.get('/api/matchups',require('./matchups'));
app.get('/api/featured', async (req,res) => {
  try { res.json({game:await featured(easternDay.format(new Date()))}); }
  catch { res.status(502).json({error:'Featured fixture unavailable.'}); }
});
async function wbcCalendar(date,end=date) {
  const url = new URL('https://wbcboxing.com/en/wp-json/tribe/events/v1/events');
  url.search = new URLSearchParams({start_date:date+' 00:00:00',end_date:end+' 23:59:59',per_page:'100'});
  const response = await fetch(url,{signal:AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error('Calendar unavailable');
  const {events} = await response.json();
  const games = events.filter(e=>e.start_date?.slice(0,10)>=date && e.start_date.slice(0,10)<=end).map(e=>({
    date:e.start_date.slice(0,10),home:e.title.replace(/<[^>]*>/g,'').replaceAll('&amp;','&'), away:'', score:'',
    status:'WBC event', state:'listed'
  }));
  return {games,note:'WBC calendar · organizer-local dates. Live boxing scores are unavailable.'};
}
async function boxingSchedule(date) {
  try { return await wbcCalendar(date); }
  catch {
    const url=new URL('https://www.thesportsdb.com/api/v1/json/123/eventsday.php');
    url.search=new URLSearchParams({d:date,s:'Boxing'});
    const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
    if (!response.ok) throw new Error('Boxing calendar unavailable');
    const data=await response.json();
    if (data.events!==null && !Array.isArray(data.events)) throw new Error('Invalid boxing calendar');
    const games=(data.events || []).filter(e=>e.strSport==='Boxing' && e.dateEvent===date)
      .map(e=>({home:e.strEvent,away:'',score:'',status:e.strStatus || 'Listed bout',state:'listed'}));
    return {games,note:'TheSportsDB boxing calendar · provider dates. Live boxing scores are unavailable.'};
  }
}
async function monthGames(league,month) {
  const [year,number]=month.split('-').map(Number);
  const last=new Date(Date.UTC(year,number,0)).toISOString().slice(0,10);
  const first=month+'-01';
    let games;
    if (league==='boxing') {
      try { games=(await wbcCalendar(first,last)).games; }
      catch {
        const url=new URL('https://www.thesportsdb.com/api/v1/json/123/eventsseason.php');
        url.search=new URLSearchParams({id:'4445',s:String(year)});
        const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
        if (!response.ok) throw new Error('Boxing season unavailable');
        const body=await response.json();
        if (!Array.isArray(body.events) && body.events!==null) throw new Error('Invalid season');
        games=(body.events || []).filter(e=>e.dateEvent?.startsWith(month+'-')).map(e=>({
          date:e.dateEvent,home:e.strEvent,status:e.strStatus || 'Listed bout'
        }));
      }
    } else {
      // Split busy NBA months so no request exceeds the scoreboard event limit.
      const ranges=[[first,month+'-15'],[month+'-16',last]];
      const batches=await Promise.all(ranges.map(async ([from,to])=>{
        const boundary=new Date(to+'T12:00:00Z');
        boundary.setUTCDate(boundary.getUTCDate()+1);
        const dates=from.replaceAll('-','')+'-'+boundary.toISOString().slice(0,10).replaceAll('-','');
        const {events}=await scoreboard(feeds.get(league),league,dates);
        return events.flatMap(event=>{
          const instant=new Date(event.date);
          if (!Number.isFinite(+instant)) return [];
          const date=easternDay.format(instant);
          if (date<from || date>to) return [];
          const teams=event.competitions?.[0]?.competitors || [];
          const home=teams.find(t=>t.homeAway==='home')?.team?.displayName;
          const away=teams.find(t=>t.homeAway==='away')?.team?.displayName;
          return [{date,start:instant.toISOString(),homeLogo:teams.find(t=>t.homeAway==='home')?.team?.logo,awayLogo:teams.find(t=>t.homeAway==='away')?.team?.logo,home:home || event.name,away:home?away:'',
            status:event.competitions?.[0]?.timeValid===false?'Time TBA':easternTime.format(instant)+' ET'}];
        });
      }));
      games=batches.flat();
    }
  return games;
}
app.get('/api/month',async (req,res)=>{
  const {league,month}=req.query;
  if ((!feeds.has(league) && league!=='boxing') || typeof month!=='string' ||
      !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({error:'Invalid league or month.'});
  try {
    const [base,extra]=await Promise.allSettled([monthGames(league,month),listings(league,month)]);
    const imported=extra.status==='fulfilled'?extra.value:[];
    if (base.status==='rejected' && !imported.length) throw base.reason;
    const games=addImported(base.status==='fulfilled'?base.value:[],imported,league);
    res.set('Cache-Control','public, s-maxage=900').json({games});
  } catch { res.status(502).json({error:'Monthly listings unavailable.'}); }
});
app.get(['/api/soccer','/api/schedule'], async (req, res) => {
  const {league, date} = req.query;
  if ((!feeds.has(league) && league !== 'boxing') || (req.path === '/api/soccer' && !leagues.has(league)) || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({error:'Choose a listed league and a valid date.'});
  }
  const day = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== date) {
    return res.status(400).json({error:'Choose a valid calendar day.'});
  }
  const key = league + date;
  const saved = cache.get(key);
  if (saved && saved.expires > Date.now()) return res.json(saved.data);
  try {
    if (league === 'boxing') {
      const daily=await boxingSchedule(date).catch(()=>null);
      if (daily?.games.length) return res.json(daily);
      const month=await monthGames(league,date.slice(0,7)).catch(()=>null);
      if (!daily && !month) throw new Error('Boxing schedule unavailable');
      return res.set('Cache-Control','public, s-maxage=300').json({games:(month || []).filter(g=>g.date===date),note:'Published boxing calendar · organizer dates.'});
    }
    const next = new Date(day);
    next.setUTCDate(day.getUTCDate()+1);
    const dates = date.replaceAll('-','')+'-'+next.toISOString().slice(0,10).replaceAll('-','');
    const [board,imported]=await Promise.all([scoreboard(feeds.get(league),league,dates).catch(()=>null),listings(league,date).catch(()=>[])]);
    if (!board && !imported.length && league!=='ufc') throw new Error('Schedule unavailable');
    const events=board?.events || [];
    const games = [];
    for (const event of events) {
      if (easternDay.format(new Date(event.date)) !== date) continue;
      for (const contest of event.competitions) {
        const teams = contest.competitors || [];
        const home = teams.find(team => team.homeAway === 'home') || teams[0];
        const away = teams.find(team => team !== home);
        const status = contest.status || event.status;
        const state = status?.type?.state;
        const started = state === 'in' || state === 'post';
        const isFight = league === 'ufc';
        const name = side => side?.team?.displayName || side?.athlete?.displayName || 'TBD';
        const time = easternTime.format(new Date(isFight ? event.date : contest.date || event.date))+' ET';
        games.push({home:name(home),away:name(away),homeLogo:home?.team?.logo,awayLogo:away?.team?.logo,
          state, start:event.date, broadcasts:(contest.broadcasts || []).flatMap(b=>b.names || []),score:started && !isFight && home?.score != null && away?.score != null ? home.score+' – '+away.score : 'vs',
          status:started || /postponed|cancel|delay|suspend/i.test(status?.type?.name || '') ? status.type.shortDetail : contest.timeValid === false ? 'Time TBA' : isFight ? 'Card starts '+time : time});
      }
      if (league === 'ufc' && !event.competitions.length) games.push({home:event.name,away:'',score:'',status:'Fight card'});
    }
    if (!games.length && league==='ufc') {
      const cards=await monthGames(league,date.slice(0,7)).catch(()=>null);
      if (!cards && !board) throw new Error('Fight calendar unavailable');
      games.push(...(cards || []).filter(card=>card.date===date));
    }
    const data = {games:addImported(games.map(game=>({...game,date})),imported,league), updated:new Date().toISOString()};
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key,{data,expires:Date.now()+60000});
    res.json(data);
  } catch {
    res.status(502).json({error:'The schedule feed is unavailable. Please retry.'});
  }
});
app.get('/api/news',require('./news'));
app.get('/api/standings',require('./standings'));
module.exports = app;
if (require.main === module) app.listen(process.env.PORT || 3000);
