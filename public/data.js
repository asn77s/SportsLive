// Sample matchups for the interactive preview. Times are Eastern.
const sports = {
  Soccer: [
    ['Premier League', 'eng.1', 'Arsenal', 'Chelsea', '10:00 AM'],
    ['Champions League', 'uefa.champions', 'Real Madrid', 'Bayern Munich', 'Time TBA'],
    ['La Liga', 'esp.1', 'Barcelona', 'Real Madrid', '3:00 PM'],
    ['Serie A', 'ita.1', 'Inter', 'Milan', '2:45 PM'],
    ['Bundesliga', 'ger.1', 'Bayern Munich', 'Dortmund', '12:30 PM'],
    ['Ligue 1', 'fra.1', 'Paris Saint-Germain', 'Marseille', '3:05 PM']
  ],
  Football: [['NFL', 'nfl', 'Philadelphia Eagles', 'New York Giants', '8:15 PM']],
  Basketball: [['NBA', 'nba', 'Boston Celtics', 'New York Knicks', '7:00 PM']],
  UFC: [['Main card', 'ufc', 'Rafael Torres', 'Miles Carter', '10:00 PM']],
  Boxing: [['Main card', 'boxing', 'Elijah Moore', 'Victor Reyes', '9:00 PM']]
};
function easternToday() {
  return new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function moveDay(date, offset) {
  const day = new Date(date + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0,10);
}
if (typeof module !== 'undefined') module.exports = {sports, easternToday};

const crestDirectories = new Map();
const crestAliases = {manutd:'manchesterunited',mancity:'manchestercity',psg:'parissaintgermain',wolves:'wolverhamptonwanderers',nottmforest:'nottinghamforest',spurs:'tottenhamhotspur',inter:'internazionale',bayernmunchen:'bayernmunich',
  fcbarcelona:'barcelona',atleticodemadrid:'atleticomadrid',deportivoalaves:'alaves',rcdespanyoldebarcelona:'espanyol',
  rracingclub:'racingsantander',rcdeportivo:'deportivo',levanteud:'levante',villarrealcf:'villarreal',celta:'celtavigo',
  caosasuna:'osasuna',elchecf:'elche',getafecf:'getafe',valenciacf:'valencia',sevillafc:'sevilla',malagacf:'malaga',
  fcbayernmunchen:'bayernmunich',hamburgersv:'hamburgsv','1fckoln':'fccologne',sportclubfreiburg:'scfreiburg',
  bayer04leverkusen:'bayerleverkusen','1fsvmainz05':'mainz',svwerderbremen:'werderbremen',fcschalke04:'schalke04',
  toulousefc:'toulouse',losclille:'lille',rclens:'lens',havreathleticclub:'lehavreac',angerssco:'angers',lemansfc:'lemans',
  rcstrasbourgalsace:'strasbourg',fclorient:'lorient',estactroyes:'troyes',olympiquelyonnais:'lyon',staderennaisfc:'staderennais',
  stadebrestois29:'brest',olympiquedemarseille:'marseille',ogcnice:'nice'};
function crestKey(name,league) {
  const key = (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return league==='nba' || league==='nfl' ? key : crestAliases[key] || key;
}
function leagueCrests(league) {
  if (!crestDirectories.has(league)) {
    const request = fetch('/api/team-crests?'+new URLSearchParams({league})).then(async response=>{
      if (!response.ok) throw new Error();
      const teams = await response.json();
      const index = new Map();
      for (const team of teams) for (const name of team.names) {
        const key = crestKey(name,league);
        if (key) index.set(key,index.has(key) && index.get(key)!==team ? null : team);
      }
      return index;
    }).catch(()=>{crestDirectories.delete(league);return new Map();});
    crestDirectories.set(league,request);
  }
  return crestDirectories.get(league);
}
function teamLabel(name,logo,league) {
  const label=document.createElement('span');
  label.className='team-name';
  label.textContent=name || '';
  if (!name || league==='ufc' || league==='boxing') return label;
  const badge=document.createElement('span');
  badge.className='team-badge';
  badge.setAttribute('aria-hidden','true');
  const words=name.trim().split(/\s+/);
  badge.textContent=words.length>1 ? words.slice(0,3).map(w=>w[0]).join('').toUpperCase() : name.slice(0,3).toUpperCase();
  label.prepend(badge);
  const tried = new Set();
  async function resolve(url) {
    if (url?.startsWith('https://') && !tried.has(url)) {
      tried.add(url);
      const img=document.createElement('img');
      img.alt='';
      img.className='club-crest';
      img.onload=()=>badge.replaceChildren(img);
      img.onerror=()=>resolve();
      img.src=url;
      return;
    }
    if (!league || /^(tbd|to be determined)$/i.test(name)) return;
    const directory=await leagueCrests(league);
    const next=directory.get(crestKey(name,league))?.logos.find(src=>!tried.has(src));
    if (next) resolve(next);
  }
  resolve(logo);
  return label;
}
