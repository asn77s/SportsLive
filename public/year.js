const get=id=>document.getElementById(id);
const now=easternToday();
const params=new URLSearchParams(location.search);
const currentYear=Number(now.slice(0,4));
const selectedYear=Number(params.get('year')) || currentYear;
let month=Number(params.get('month')) || Number(now.slice(5,7));
if (!Number.isInteger(month) || month<1 || month>12) month=1;
let version=0;
const monthNames=Array.from({length:12},(_,i)=>new Date(2000,i,1).toLocaleString('en-US',{month:'long'}));
for (let y=currentYear-2;y<=currentYear+3;y++) get('year').add(new Option(y,y));
get('year').value=String(Math.min(currentYear+3,Math.max(currentYear-2,selectedYear)));
for (const sport of Object.keys(sports)) get('category').add(new Option(sport));
if (Object.hasOwn(sports,params.get('sport'))) get('category').value=params.get('sport');
function node(tag,text) {
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
}
function dayLink(date,sport) {
  const link=node('a',new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}));
  link.href='/?'+new URLSearchParams({schedule:sport.toLowerCase(),date});
  return link;
}
function teamLabel(name,logo) {
  const span=node('span',name);
  if (logo?.startsWith('https://')) {
    const image=document.createElement('img');
    image.alt='';image.loading='lazy';image.src=logo;image.className='club-crest';
    image.onerror=()=>image.remove();span.prepend(image);
  }
  return span;
}
function showGames(panel,games,sport) {
  if (!games.length) {panel.append(node('p','No fixtures listed for this month yet.'));return;}
  for (const game of games.sort((a,b)=>a.date.localeCompare(b.date))) {
    const row=document.createElement('div');
    row.className='fixture-day';
    const teams=node('span','');
    teams.append(teamLabel(game.home,game.homeLogo));
    if (game.away) teams.append(' vs ',teamLabel(game.away,game.awayLogo));
    row.append(dayLink(game.date,sport),teams,node('small',game.status));
    panel.append(row);
  }
}
async function load(panel,sport,league,period,request) {
  const msg=node('p','Loading fixtures…');
  panel.append(msg);
  try {
    const r=await fetch('/api/month?'+new URLSearchParams({league,month:period}));
    if (!r.ok) throw new Error();
    const {games}=await r.json();
    if (version!==request) return;
    msg.remove();
    showGames(panel,games,sport);
  } catch {
    if (version!==request) return;
    msg.textContent='Monthly feed unavailable. Choose a date to check daily listings.';
    const days=new Date(Number(period.slice(0,4)),Number(period.slice(5)),0).getDate();
    const links=node('div','');
    for(let d=1;d<=days;d++) links.append(dayLink(period+'-'+String(d).padStart(2,'0'),sport),' ');
    panel.append(links);
  }
}
function render() {
  const request=++version;
  const year=get('year').value, category=get('category').value;
  const period=year+'-'+String(month).padStart(2,'0');
  history.replaceState(null,'','?'+new URLSearchParams({year,month,sport:category}));
  get('period').textContent=monthNames[month-1]+' '+year;
  for(const [i,b] of [...get('months').children].entries()) b.setAttribute('aria-pressed',i+1===month);
  get('list').replaceChildren();
  for (const [sport,rows] of Object.entries(sports)) {
    if (category!=='All sports' && category!==sport) continue;
    for(const [name,code] of rows) {
      const panel=document.createElement('section');
      panel.append(node('h3',name==='Main card'?sport:name));
      get('list').append(panel);
      load(panel,sport,code,period,request);
    }
  }
}
for (const [i,name] of monthNames.entries()) {
  const b=node('button',name.slice(0,3));b.setAttribute('aria-label',name);
  b.onclick=()=>{month=i+1;render();};get('months').append(b);
}
get('year').onchange=get('category').onchange=render;
render();
