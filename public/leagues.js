document.addEventListener('DOMContentLoaded',()=>{
  const selector=document.getElementById('standing-league');
  const search=document.getElementById('standing-team');
  const tables=document.getElementById('tables');
  const leagues=[...sports.Soccer,...sports.Basketball,...sports.Football];
  for (const [name,code] of leagues) selector.add(new Option(name,code));
  const query=new URLSearchParams(location.search).get('leagues');
  if (leagues.some(([,code])=>code===query)) selector.value=query;
  const venues = {
    'eng.1':{"name":"Old Trafford","author":"Pure-football","file":"Oldtrafford_1.jpg","path":"5/53"},
    'uefa.champions':{"name":"Wembley Stadium","author":"John Seb Barber","file":"Wembley_Stadium_panorama.jpg","path":"1/1c"},
    'esp.1':{"name":"Santiago Bernabéu","author":"Fernando Pascullo","file":"Panoramic_santiago_bernabeu.jpg","path":"1/1f"},
    'ger.1':{"name":"Allianz Arena","author":"abaicus","file":"Allianz_Arena_(22916770899).jpg","path":"9/9c"},
    'ita.1':{"name":"San Siro","author":"PetarStoychev48","file":"Stadio_San_Siro_Milano_panorama.jpg","path":"3/3d"},
    'fra.1':{"name":"Parc des Princes","author":"Evertoz","file":"Paris,_France,_Saint-Germain,_Parc_des_Princes,_field.jpg","path":"b/b4"},
    'nba':{"name":"Madison Square Garden","author":"Ganley894","file":"Madison_Square_Garden_court.jpg","path":"9/91"},
    'nfl':{"name":"Lambeau Field","author":"Lordmontu","file":"Lambeau_Field_panorama.jpg","path":"c/c7"}
  };
  const photo = document.getElementById('standing-photo');
  const credit = document.getElementById('standing-credit');
  const competition = document.getElementById('standing-competition');
  function setBanner(code) {
    const venue = venues[code];
    const file = encodeURIComponent(venue.file);
    const original = 'https://upload.wikimedia.org/wikipedia/commons/'+venue.path+'/'+file;
    photo.onerror = () => {photo.onerror=null;photo.src=original;};
    photo.src = code==='eng.1' ? original : 'https://upload.wikimedia.org/wikipedia/commons/thumb/'+venue.path+'/'+file+'/1280px-'+file;
    credit.href = 'https://commons.wikimedia.org/wiki/File:'+file;
    credit.textContent = venue.name+' · '+venue.author;
    credit.title = 'Photo source and license · cropped, monochrome';
    competition.textContent = selector.selectedOptions[0].text;
  }
  let groups=[],revision=0;
  function paint() {
    const code=selector.value;
    const soccer=sports.Soccer.some(([,key])=>key===code);
    const columns=soccer?[['played','P'],['wins','W'],['ties','D'],['losses','L'],['diff','GD'],['points','Pts']]:
      [['wins','W'],['losses','L'],...(code==='nfl'?[['ties','T']]:[]),['pct','Win %']];
    tables.replaceChildren();
    for(const group of groups) {
      const rows=group.rows.filter(r=>r.name.toLowerCase().includes(search.value.trim().toLowerCase()));
      if(!rows.length) continue;
      const table=document.createElement('table');
      table.createCaption().textContent=group.name || selector.selectedOptions[0].text;
      const header=table.createTHead().insertRow();
      for(const label of ['Pos','Team',...columns.map(c=>c[1])]) {
        const cell=element('th',label);cell.scope='col';if(label==='Team') cell.className='club';header.append(cell);
      }
      const body=table.createTBody();
      for(const team of rows) {
        const row=body.insertRow();
        row.insertCell().textContent=team.rank;
        const club=row.insertCell();club.className='club';club.textContent=team.name;
        if(team.logo) {const img=document.createElement('img');img.src=team.logo;img.alt='';img.onerror=()=>img.remove();club.prepend(img);}
        for(const [key] of columns) row.insertCell().textContent=team[key] ?? '—';
      }
      tables.append(table);
    }
    if(!tables.childElementCount) tables.textContent='No team matches your search.';
  }
  async function load() {
    const token=++revision;
    setBanner(selector.value);
    groups=[];tables.textContent='Loading standings…';
    try {
      const response=await fetch('/api/standings?'+new URLSearchParams({league:selector.value}));
      if(!response.ok) throw new Error();
      const data=await response.json();
      if(token!==revision) return;
      groups=data.groups;
      if (groups.length===1 && groups[0].name) competition.textContent=groups[0].name;
      paint();
    } catch {
      if(token!==revision) return;
      tables.textContent='Standings temporarily unavailable. ';
      const retry=element('button','Retry');retry.onclick=load;tables.append(retry);
    }
  }
  selector.onchange=()=>{search.value='';history.replaceState(null,'','/?'+new URLSearchParams({leagues:selector.value}));load();};
  search.oninput=()=>{if(groups.length) paint();};
  if(standingsOpen) load();
});
