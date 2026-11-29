const assert=require('node:assert/strict');
const test=require('node:test');
const C=require('../src/core.js');
const M=require('../src/management.js');
const {Engine}=require('../src/engine.js');
const make=require('./fixture.js');

function setup(modes,config={},stage='late'){
 const g=make(stage);
 const entries=new Map();
 const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
 const create=()=>{
  const engine=new Engine(()=>g,storage,{exclusive:()=>true});
  engine.locked=true;
  return engine;
 };
 let now=Date.now();
 const engine=create();
 engine.set({remember:true,managed:{saveId:g.fullDate,modes:{ascension:'settle',...modes}},ascendCombo:false,...config});
 return{g,engine,storage,create,time:()=>now,tick(active=engine,elapsed=1100){now+=elapsed;active.pulse(now);}};
}
function reward(g,price=300){
 const name='Increased merriness';
 const upgrade={name,id:9997,unlocked:1,bought:0,pool:'',getPrice:()=>price,buy(){
  g.Spend(this.getPrice());
  this.bought=1;
  g.owned.add(name);
 }};
 g.Upgrades[name]=upgrade;
 g.santaDrops=[name];
 g.reindeerDrops=g.easterEggs=g.halloweenDrops=g.heartDrops=[];
 return upgrade;
}
function nearTemple(g,engine,balance=1000){
 const temple=g.Objects.Temple;
 temple.amount=0;
 temple.getPrice=()=>950;
 g.cookies=balance;
 g.cookiesPs=g.unbuffedCps=100;
 engine.set({purchaseMode:'plan',target:'b:'+temple.id,purchasePlanSave:g.fullDate});
 return temple;
}
function finishingGarden(g,now){
 const field=g.Objects.Farm.minigame,plant=field.plants.bakeberry;
 field.plot.forEach(row=>row.forEach(tile=>{tile[0]=0;tile[1]=0;}));
 field.plot[2][2]=[plant.id+1,plant.mature-1];
 field.nextStep=now+7000;
 return{field,plant};
}
test('a confirmed purchase protects a shared budget and the chosen action is the one dispatched',()=>{
 const {g,engine,tick,time}=setup({purchase:'efficient',pantheon:'lineup',season:'collection'});
 const temple=nearTemple(g,engine);
 const bonus=reward(g);
 const plan=engine.planEconomy(engine.c,time());
 assert.equal(plan.goal.cost,950);
 assert.equal(plan.held,950);
 assert.equal(plan.action.rule,'purchase');
 assert(plan.alternatives.some(item=>item.rule==='season'&&item.waiting.includes('预算')));
 tick();
 assert.equal(temple.amount,1);
 assert.equal(g.cookies,50);
 assert(!bonus.bought);
 assert.equal(engine.c.purchaseMode,'efficient');
 g.Earn(300);
 assert.equal(engine.planEconomy().action.rule,'season');
 tick();
 assert(bonus.bought);
 assert.equal(g.cookies,50);
});

test('a waiting target allows harvesting but holds back a purchase that consumes the saved funds',()=>{
 const {g,engine,tick}=setup({purchase:'efficient',pantheon:'lineup',season:'collection',garden:'cycle'});
 nearTemple(g,engine,900);
 const bonus=reward(g);
 const crop=g.Objects.Farm.minigame.plants.bakeberry;
 const plan=engine.planEconomy();
 assert.equal(plan.held,900);
 assert.equal(plan.action.rule,'plant');
 assert.equal(plan.action.cost,0);
 tick();
 assert(crop.unlocked);
 assert(!bonus.bought);
 assert.equal(g.cookies,900);
});

test('disposable budget gives other managed actions a turn without interrupting a funded target',()=>{
 const {g,engine}=setup({purchase:'efficient',garden:'cycle'});
 const run=M.execution(g,engine.c);
 const field=g.Objects.Farm.minigame;
 field.plot.forEach(row=>row.forEach(tile=>{tile[0]=0;tile[1]=0;}));
 field.plants.bakeberry.unlocked=1;
 g.cookies=1e12;
 const store=engine.planPurchase();
 const initial=M.economyPlan(g,run,{purchase:store,consecutive:0});
 assert.equal(initial.action.rule,'purchase');
 const rotation=M.economyPlan(g,run,{purchase:store,consecutive:3});
 assert.equal(rotation.action.rule,'plant');
 assert(rotation.action.cost>0);
 assert(rotation.action.cost+rotation.goal.cost<=g.cookies);
});

test('a changed target detected after a snapshot cancels the stale seasonal purchase',()=>{
 const {g,engine,tick}=setup({purchase:'efficient',season:'collection'});
 const bonus=reward(g);
 const goal=g.Objects.Temple;
 g.cookies=1000;
 goal.getPrice=()=>950;
 const backup=engine.backup.bind(engine);
 engine.backup=(label,...args)=>{
  const entry=backup(label,...args);
  if(label==='季节托管花费前')engine.set({
   purchaseMode:'plan',target:'b:'+goal.id,purchasePlanSave:g.fullDate
  });
  return entry;
 };
 assert.equal(engine.planEconomy().action.rule,'season');
 tick();
 assert(!bonus.bought);
 assert.equal(g.cookies,1000);
 assert.equal(engine.planEconomy().action.rule,'purchase');
 tick();
 assert.equal(g.cookies,50);
});

test('transient purchase refusal is retried later and does not release the target budget',()=>{
 const {g,engine,tick,time}=setup({purchase:'efficient',season:'collection'});
 const temple=nearTemple(g,engine);
 const bonus=reward(g);
 const buy=temple.buy;
 temple.buy=()=>false;
 tick();
 assert.equal(temple.amount,0);
 assert(!bonus.bought);
 const retry=engine.planEconomy(engine.c,time());
 assert.equal(retry.action,undefined);
 assert.equal(retry.held,950);
 temple.buy=buy;
 tick(engine,5100);
 assert.equal(temple.amount,1);
 assert(!bonus.bought);
});

test('nearly ripe new seeds survive a short persistent delay before settlement and restart',()=>{
 const {g,engine,tick,time,create}=setup({garden:'cycle'}, {},'ascension');
 const {field,plant}=finishingGarden(g,time());
 tick();
 tick();
 const wait=engine.ascentJob().gardenWait;
 assert.equal(wait.plant,'bakeberry');
 assert.equal(wait.until,field.nextStep+2000);
 assert.equal(g.OnAscend,0);
 const restored=create();
 tick(restored);
 assert.equal(restored.ascentJob().gardenWait.until,wait.until);
 assert(!plant.unlocked);
 assert(!C.has(g,'Chocolate egg'));
 field.plot[2][2][1]=plant.mature;
 tick(restored);
 assert(plant.unlocked);
 assert.equal(g.OnAscend,0);
 tick(restored);
 assert(C.has(g,'Chocolate egg'));
 tick(restored);
 assert.equal(g.OnAscend,1);
});

test('the harvest deadline cannot drift when ticks stall; frozen and protected tiles never request a delay',()=>{
 const {g,engine,tick,time}=setup({garden:'cycle'}, {},'ascension');
 const {field}=finishingGarden(g,time());
 engine.set({protectedTiles:['2,2']});
 assert.equal(M.ascensionHarvestWait(g,engine.c,time()),null);
 engine.set({protectedTiles:[]});
 field.freeze=1;
 assert.equal(M.ascensionHarvestWait(g,engine.c,time()),null);
 field.freeze=0;
 tick();
 tick();
 const until=engine.ascentJob().gardenWait.until;
 field.nextStep+=120000;
 tick(engine,until-time()+100);
 assert(C.has(g,'Chocolate egg'));
 tick();
 assert.equal(g.OnAscend,1);
 assert(!field.plants.bakeberry.unlocked);
});

test('late heavenly goals use live prerequisites and affordability and stop empty resets',()=>{
 const {g,engine,tick}=setup({events:'idle',season:'collection'}, {},'ascension');
 for(const upgrade of g.UpgradesByPool.prestige){
  upgrade.bought=1;
  g.owned.add(upgrade.name);
 }
 function heavenly(id,name,price,parents=[]){
  const row={id,name,getPrice:()=>price,parents:parents.map(name=>g.Upgrades[name]),pool:'prestige',bought:0,buy(){
   assert(g.OnAscend&&this.canBePurchased&&price<=g.heavenlyChips);
   g.heavenlyChips-=price;
   this.bought=1;
   g.owned.add(name);
   g.BuildAscendTree();
  }};
  g.Upgrades[name]=row;
  g.UpgradesByPool.prestige.push(row);
  return row;
 }
 heavenly(904,'Sugar baking',2e8).bought=1;
 g.owned.add('Sugar baking');
 const crystal=heavenly(900,'Sugar crystal cookies',1e9,['Sugar baking']);
 const halo=heavenly(902,'Halo gloves',5555);
 const gloves=heavenly(901,'Aura gloves',555555555,['Halo gloves']);
 const conditional=heavenly(903,'Cat ladies',1);
 conditional.showIf=()=>false;
 g.heavenlyChips=0;
 assert(!engine.planAscension().ready);
 assert.equal(engine.planAscension().cost,5555);
 g.heavenlyChips=2e9;
 let plan=engine.planAscension();
 assert(plan.ready);
 assert(plan.rows.some(row=>row.upgrade===crystal));
 assert(plan.rows.findIndex(row=>row.upgrade===halo)<plan.rows.findIndex(row=>row.upgrade===gloves));
 assert(plan.cost<=g.heavenlyChips+plan.gained);
 assert(plan.rows.every(row=>row.upgrade!==conditional));
 engine.set({blocked:['u:900','u:902']});
 plan=engine.planAscension();
 assert.equal(plan.ready,undefined);
 assert.deepEqual(plan.names,[]);
 assert.match(plan.reason,/暂无可验证/);
 engine.set({blocked:[]});
 for(let i=0;i<20&&g.resets===0;i++)tick();
 assert.equal(g.resets,1);
 assert(C.has(g,'Sugar crystal cookies'));
 assert(C.has(g,'Aura gloves'));
 assert(!C.has(g,'Cat ladies'));
});
