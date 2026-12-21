// Public ship classification regression tests; no private hangar data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'src/template.html'),'utf8');
const cat=JSON.parse(fs.readFileSync(path.join(root,'catalog/ship-roles.json'),'utf8'));
const a=src.indexOf('function englishLabel(value)'),b=src.indexOf('function rebuildReferenceModels(',a);
assert.ok(a>=0&&b>a);
const roleById=Object.fromEntries(cat.lanes.flatMap(l=>l.roles.map(r=>[r.id,r])));
const context={roleById,KNOWN_GROUND:/^(roc|ursa|nox)/i,validRole:id=>Boolean(roleById[id]),
 tierForCount:(crew,ground)=>ground?'ground':crew===null?'unknown':crew<=1?'solo':crew===2?'duo':crew<=4?'small':crew<=8?'multi':'fleet'};
const classify=vm.runInNewContext(src.slice(a,b)+'\nclassifyPublicShip;',context);
const hyun=classify({name:'Hyun',type:{en_EN:'Multi'},foci:[{en_EN:'Generalist'}],
 description:{en_EN:'Industrial vessel coming standard with equipment for both mining and salvaging.'},
 crew:{min:1,max:1},manufacturer:{name:'Gatac Manufacture'}});
assert.equal(hyun.role,'mining');assert.equal(hyun.tier,'solo');assert.deepEqual(Array.from(hyun.secondary),['salvage']);
const focusHybrid=classify({name:'Future Industry Hybrid',type:'Industrial',foci:[{en_EN:'Mining / Salvage'}],crew:{max:2}});
assert.equal(focusHybrid.role,'mining');assert.deepEqual(Array.from(focusHybrid.secondary),['salvage']);
const generalist=classify({name:'Cargo Generalist',type:'Multi',foci:[{en_EN:'Generalist'}],
 description:'Carries mined ore and salvaged goods, with future modular upgrades.',crew:{max:1}});
assert.equal(generalist.role,'generalist');assert.deepEqual(Array.from(generalist.secondary),[]);
assert.deepEqual(cat.rulebook['Hyūn'],cat.codeRules['GAMA_Hyun']);
console.log('Hyūn and hybrid-role inference pass.');

// Exercise the generated app with a minimal DOM and synthetic public responses.
async function testRefresh(){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const nodes=new Map(),cache=new Map();
 const node=()=>({value:'',textContent:'',append(){},showModal(){this.open=true},
  addEventListener(name,fn){this[name]=fn}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 get('data').textContent=html.split('id="data" type="application/json">')[1].split('</script>')[0];
 get('currentVersion').textContent=html.match(/id="currentVersion">(v[\d.]+)</)[1];
 get('laneFilter').value='ALL';
 get('showUnowned').checked=true;
 const rows=Array.from({length:31},(_,i)=>({name:'Test '+i,focus:'Generalist'}));
 const prospector={name:'Prospector',focus:'Mining',career:'Repair <example>'};
 rows.push(prospector,{name:'Galaxy',role:'Medical',career:'Refining'},
  {name:'Gatac Hyun',foci:['Mining'],vehicle_role:'Salvage'},
  {name:'New Hybrid',focus:'Generalist',role:'Salvage',career:'Mining'});
 rows.push({name:'600i Explorer',type:'Exploration'},
  {name:'400i',type:'Exploration',focus:'Pathfinding'});
 const sandbox=vm.createContext({document:{documentElement:{},getElementById:get,createElement:node,querySelectorAll:()=>[]},
  localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},
  URL,AbortController,setTimeout,clearTimeout,alert(){},
  fetch:async url=>({ok:true,json:async()=>url.includes('ground-vehicles')?[]:rows})});
 const run=code=>vm.runInContext(code,sandbox);
 await run(html.split('<script>')[1].split('</script>')[0]);
 assert.match(get('catalogStatus').textContent,/updated from/);
 assert.equal(get('version').textContent,get('currentVersion').textContent);
 get('patchNotes').onclick();
 assert.ok(get('history').open);
 const review=()=>get('checkRows').innerHTML;
 assert.match(review(),/Prospector/);
 assert.match(review(),/Repair &lt;example&gt;/);
 assert.doesNotMatch(review(),/Galaxy|Hyūn|New Hybrid/);
 assert.doesNotMatch(review(),/600i Explorer/);
 assert.match(review(),/400i/);
 assert.equal(get('kpis').hidden,true);
 get('search').value='test';
 get('trySample').onclick();
 assert.equal(run('ships.length'),8);
 assert.ok(run("ships.every(s=>s.role!=='review')"));
 assert.ok(run("ships.find(s=>s.name==='Hyūn').secondary.includes('salvage')"));
 assert.ok(run("ships.find(s=>s.name==='Galaxy').moduleRoles.length>0"));
 assert.equal(get('exportJson').disabled,false);
 assert.match(run("fleetMapSvg(ships,true).svg"),/<svg/);
 assert.match(get('content').innerHTML,/Hyūn/);
 assert.match(html,/href="https:\/\/github.com\/Smiffleblurf\/sc-fleet-atlas\/issues\/new"/);
 assert.match(get('version').textContent,/^v\d+\.\d+\.\d+$/);
 assert.match(get('checkSummary').textContent,/Sample fleet/);
 assert.equal(get('search').value,'');
 assert.equal(get('showUnowned').checked,false);
 assert.throws(()=>run("importFleet([], 'bad.json')"));
 assert.equal(run('ships.length'),8);
 run("tab='coverage'; render(); tab='roster'; render()");
 assert.match(get('content').innerHTML,/eight example ships/);
 get('trySample').onclick();
 assert.equal(run('ships.length'),0);
 assert.equal(get('showUnowned').checked,true);
 assert.equal(get('search').value,'test');
 assert.equal(get('exportJson').disabled,true);
 get('trySample').onclick();
 await run('syncPublicCatalog()');
 assert.match(get('catalogStatus').textContent,/cached/);
 assert.ok(run("publicClassification('New Hybrid').secondary.includes('salvage')"));
 run("importFleet([{name:'Prospector'}],'test.json')");
 assert.equal(run('sampleMode'),false);
 assert.equal(get('sampleCard').hidden,true);
 assert.equal(get('hideEmpty').checked,false);
 get('trySample').onclick();
 assert.equal(run('ships.length'),1);
 assert.doesNotMatch(JSON.stringify([...cache.values()]),/test.json|Sample fleet/);
 const edit=value=>get('content').change({target:{matches:()=>true,dataset:{edit:'role',id:'0'},value}});
 edit('science');
 prospector.career='Mining';
 await get('checkUpdates').click();
 assert.equal(run("publicClassification('Prospector').role"),'mining');
 assert.equal(run('ships[0].role'),'science');
 assert.match(review(),/Your roster/);
 assert.doesNotMatch(review(),/Repair/);
 edit('review');
 await get('checkUpdates').click();
 assert.equal(run('ships[0].role'),'review');
}
testRefresh().catch(err=>{console.error(err);process.exitCode=1});
