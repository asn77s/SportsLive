document.addEventListener('DOMContentLoaded',()=>{
  const selector=document.getElementById('standing-league');
  const search=document.getElementById('standing-team');
  const tables=document.getElementById('tables');
  const leagues=[...sports.Soccer,...sports.Basketball,...sports.Football];
  for (const [name,code] of leagues) selector.add(new Option(name,code));
  const query=new URLSearchParams(location.search).get('leagues');
  if (leagues.some(([,code])=>code===query)) selector.value=query;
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
    groups=[];tables.textContent='Loading standings…';
    try {
      const response=await fetch('/api/standings?'+new URLSearchParams({league:selector.value}));
      if(!response.ok) throw new Error();
      const data=await response.json();
      if(token!==revision) return;
      groups=data.groups;paint();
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
