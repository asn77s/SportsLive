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
app.get('/api/featured', async (req,res) => {
  try { res.json({game:await featured(easternDay.format(new Date()))}); }
  catch { res.status(502).json({error:'Featured fixture unavailable.'}); }
});
async function wbcCalendar(date) {
  const url = new URL('https://wbcboxing.com/en/wp-json/tribe/events/v1/events');
  url.search = new URLSearchParams({start_date:date+' 00:00:00',end_date:date+' 23:59:59',per_page:'100'});
  const response = await fetch(url,{signal:AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error('Calendar unavailable');
  const {events} = await response.json();
  const games = events.filter(e=>e.start_date?.startsWith(date)).map(e=>({
    home:e.title.replace(/<[^>]*>/g,'').replaceAll('&amp;','&'), away:'', score:'',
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
    if (league === 'boxing') return res.set('Cache-Control','public, s-maxage=300').json(await boxingSchedule(date));
    const next = new Date(day);
    next.setUTCDate(day.getUTCDate()+1);
    const dates = date.replaceAll('-','')+'-'+next.toISOString().slice(0,10).replaceAll('-','');
    const {events} = await scoreboard(feeds.get(league),league,dates);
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
    const data = {games, updated:new Date().toISOString()};
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key,{data,expires:Date.now()+60000});
    res.json(data);
  } catch {
    res.status(502).json({error:'The schedule feed is unavailable. Please retry.'});
  }
});
module.exports = app;
if (require.main === module) app.listen(process.env.PORT || 3000);
