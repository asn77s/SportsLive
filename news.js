const feeds = {
  Soccer: ['soccer/eng.1','soccer/uefa.champions','soccer/esp.1','soccer/ita.1','soccer/ger.1','soccer/fra.1'],
  Basketball: ['basketball/nba','basketball/wnba'],
  Football: ['football/nfl','football/college-football'],
  UFC: ['mma/ufc'],
  Boxing: ['boxing/boxing']
};
const sections = {Soccer:'football', Basketball:'basketball', Football:'american-football', UFC:'mixed-martial-arts', Boxing:'boxing'};
const cached = new Map();
async function espn(feed) {
  const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/'+feed+'/news',{signal:AbortSignal.timeout(4800)});
  if (!res.ok) throw new Error();
  const {articles} = await res.json();
  return articles.map(a => ({title:a.headline,url:a.links?.web?.href,image:a.images?.[0]?.url,date:a.published,source:'ESPN'}));
}
function field(item, tag) {
  const value = item.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','i'))?.[1] || '';
  return value.trim().replace(/^<!\[CDATA\[|\]\]>$/g,'').replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'");
}
async function bbc(section) {
  const res = await fetch('https://feeds.bbci.co.uk/sport/'+section+'/rss.xml',{signal:AbortSignal.timeout(4800)});
  if (!res.ok) return [];
  const xml = await res.text();
  return Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g), ([,item]) => ({
    title:field(item,'title'),url:field(item,'link'),date:field(item,'pubDate'),source:'BBC Sport',
    image:item.match(/<media:thumbnail[^>]*\burl="([^"]+)"/)?.[1]
  }));
}
module.exports = async (req,res) => {
  const sport = req.query.sport;
  if (typeof sport !== 'string' || !Object.hasOwn(feeds,sport)) return res.status(400).json({error:'Unknown sport'});
  const saved = cached.get(sport);
  if (saved && Date.now()-saved.time < 300000) return res.json({articles:saved.articles});
  const batches = await Promise.allSettled([...feeds[sport].map(espn),bbc(sections[sport])]);
  const articles = batches.filter(b=>b.status==='fulfilled').flatMap(b=>b.value)
    .filter(a=>a.title && /^https?:\/\//i.test(a.url))
    .sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
  const unique = [...new Map(articles.map(a=>[a.url,a])).values()].slice(0,24);
  if (!unique.length) return saved ? res.json({articles:saved.articles}) : res.status(502).json({error:'News unavailable'});
  cached.set(sport,{time:Date.now(),articles:unique});
  return res.set('Cache-Control','public, s-maxage=300, stale-while-revalidate=600').json({articles:unique});
};
