document.addEventListener('DOMContentLoaded',()=>{
  if (!standingsOpen) return;
  const picker=document.getElementById('standing-picker');
  const summary=picker.querySelector('summary');
  const choice=document.getElementById('standing-choice');
  const menu=document.getElementById('standing-options');
  const search=document.getElementById('standing-team');
  const tables=document.getElementById('tables');
  const leagues=[...sports.Soccer,...sports.Basketball,...sports.Football];
  const query=new URLSearchParams(location.search).get('leagues');
  let selected=leagues.find(([,code])=>code===query) || leagues[0];
  const logoIds={'eng.1':23,'uefa.champions':2,'esp.1':15,'ger.1':10,'ita.1':12,'fra.1':9};
  function leagueBadge(name,code) {
    const img=document.createElement('img');
    img.alt='';
    img.src=logoIds[code] ? 'https://a.espncdn.com/i/leaguelogos/soccer/500/'+logoIds[code]+'.png' :
      'https://a.espncdn.com/i/teamlogos/leagues/500/'+code+'.png';
    img.onerror=()=>img.replaceWith(element('span',name.split(' ').map(word=>word[0]).join(''),'league-monogram'));
    return img;
  }
  function syncPicker() {
    choice.replaceChildren(leagueBadge(...selected),document.createTextNode(selected[0]));
    for (const button of menu.children) button.setAttribute('aria-pressed',String(button.value===selected[1]));
  }
  for (const league of leagues) {
    const [name,code]=league;
    const button=element('button',name);
    button.type='button';button.value=code;
    button.prepend(leagueBadge(name,code));
    button.onclick=()=>{
      picker.open=false;
      summary.focus();
      if (selected[1]===code) return;
      selected=league;
      syncPicker();
      search.value='';
      history.replaceState(null,'','/?'+new URLSearchParams({leagues:code}));
      load();
    };
    menu.append(button);
  }
  syncPicker();
  document.addEventListener('click',event=>{if (!picker.contains(event.target)) picker.open=false;});
  // Close only after focus has actually moved outside the picker. A focusout
  // handler can close <details> before an option receives its click on touch
  // browsers, leaving the original league selected.
  document.addEventListener('focusin',event=>{
    if (picker.open && !picker.contains(event.target)) picker.open=false;
  });
  picker.addEventListener('keydown',event=>{
    if (event.key==='Escape') {picker.open=false;summary.focus();return;}
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault();
    picker.open=true;
    const buttons=[...menu.children], index=buttons.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:index<0?buttons.findIndex(b=>b.value===selected[1]):
      (index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    buttons[next].focus();
  });
  function searchKey(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  }
  const commonNames={parissaintgermain:['psg','paris saint german'],manchesterunited:['man utd','man united','mufc'],
    manchestercity:['man city','mcfc'],tottenhamhotspur:['spurs'],wolverhamptonwanderers:['wolves'],
    goldenstatewarriors:['gsw']};
  function matchesTeam(team,term) {
    const name=searchKey(team.name);
    const initials=team.name.split(/[\s-]+/).map(word=>word[0]).join('');
    return [team.name,initials,...(team.aliases || []),...(commonNames[name] || [])].some(value=>searchKey(value).includes(term));
  }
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
    competition.textContent = selected[0];
  }
  let groups=[],revision=0;
  function paint() {
    const code=selected[1];
    const soccer=sports.Soccer.some(([,key])=>key===code);
    const columns=soccer?[['played','P'],['wins','W'],['ties','D'],['losses','L'],['diff','GD'],['points','Pts']]:
      [['wins','W'],['losses','L'],...(code==='nfl'?[['ties','T']]:[]),['pct','Win %']];
    tables.replaceChildren();
    const term=searchKey(search.value);
    for(const group of groups) {
      const rows=group.rows.filter(r=>matchesTeam(r,term));
      if(!rows.length) continue;
      const table=document.createElement('table');
      table.createCaption().textContent=group.name || selected[0];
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
    setBanner(selected[1]);
    groups=[];tables.textContent='Loading standings…';
    try {
      const response=await fetch('/api/standings?'+new URLSearchParams({league:selected[1]}));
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
  search.oninput=()=>{if(groups.length) paint();};
  load();
});
