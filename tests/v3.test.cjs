const assert=require('node:assert/strict');
const test=require('node:test');
const C=require('../src/core.js');
const M=require('../src/management.js');
const {Engine}=require('../src/engine.js');
const make=require('./fixture.js');

function setup(modes={},config={},stage='late'){
 const g=make(stage),data=new Map();
 const storage={
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>data.set(key,value),
  removeItem:key=>data.delete(key)
 };
 const create=()=>{
  const engine=new Engine(()=>g,storage,{exclusive:()=>true});
  engine.locked=true;
  return engine;
 };
 const engine=create();
 engine.set({remember:true,managed:{saveId:g.fullDate,modes},...config});
 let time=Date.now();
 const tick=active=>{time+=1010;active.pulse(time);};
 return{g,storage,engine,create,tick,data};
}

test('function upgrades use the current play style and preserve the reserve',()=>{
 const g=make(),item=g.Upgrades['Lucky day'];
 g.UpgradesInStore=[item];
 g.ObjectsById=[];
 const base=C.config({golden:true,reserveMode:'custom',reserve:100});
 g.cookies=item.basePrice+99;
 assert.equal(C.purchasePlan(g,base).next,undefined);
 g.cookies++;
 assert.equal(C.purchasePlan(g,base).next.object,item);
 assert.equal(C.purchasePlan(g,{...base,golden:false}).next,undefined);
 assert.equal(C.purchasePlan(g,{...base,challenge:'noUpgrade'}).next,undefined);
 item.isVaulted=()=>true;
 assert.equal(C.purchasePlan(g,base).next,undefined);
});

test('managed procurement restores prestige power before starting minigames and gathering training materials',()=>{
 const {g,engine}=setup({purchase:'efficient',pantheon:'lineup',market:'development',ascension:'settle'});
 g.prestige=741;
 g.Objects.Temple.amount=0;
 g.Objects.Cursor.level=2;
 g.Objects.Bank.minigame.officeLevel=0;
 g.Objects.Bank.minigame.offices=[{cost:[100,2]}];
 const stand={id:130,name:'Heavenly cookie stand',pool:'',unlocked:0,bought:0,getPrice:()=>1111};
 const secret={id:129,name:'Heavenly chip secret',dname:'天堂碎片秘密',pool:'',unlocked:1,bought:0,
  getPrice:()=>11,buy(){
   g.Spend(this.getPrice());
   this.bought=1;
   g.owned.add(this.name);
   stand.unlocked=1;
  }};
 g.UpgradesInStore=[secret,stand];
 const run=()=>M.execution(g,engine.c);
 assert.equal(M.purchasePlan(g,run()).next?.object,secret);
 engine.set({blocked:['u:129']});
 assert.equal(M.purchasePlan(g,run()).next?.object,g.Objects.Temple);
 engine.set({blocked:[],reserveMode:'custom',reserve:g.cookies-10});
 assert.equal(M.purchasePlan(g,run()).next,undefined);
 engine.set({reserveMode:'none'});
 g.buffs['Click frenzy']={multClick:777};
 assert.equal(M.purchasePlan(g,run()).next,undefined);
 delete g.buffs['Click frenzy'];
 engine.purchase(run());
 assert(C.has(g,'Heavenly chip secret'));
 assert.equal(M.purchasePlan(g,run()).next?.object,stand);
 stand.unlocked=0;
 g.Objects.Temple.amount=1;
 assert.equal(M.purchasePlan(g,run()).next?.object,g.Objects.Cursor);
});

test('managed procurement saves for an imminent unlock before buying an expensive event upgrade',()=>{
 const {g,engine}=setup({purchase:'efficient',pantheon:'lineup',events:'idle',ascension:'settle'});
 const temple=g.Objects.Temple,luck=g.Upgrades['Lucky day'];
 temple.amount=0;
 temple.getPrice=()=>1400;
 luck.getPrice=()=>900;
 g.cookies=1000;
 g.cookiesPs=g.unbuffedCps=50;
 g.UpgradesInStore=[luck];
 const run=()=>M.execution(g,engine.c);
 const available=()=>C.purchases(g,run()).filter(row=>row.object===luck);
 assert.equal(C.purchasePlan(g,run(),{rows:available()}).next.object,luck);
 let plan=M.purchasePlan(g,run(),{rows:available()});
 assert.equal(plan.target.object,temple);
 assert.equal(plan.seconds,8);
 assert.equal(plan.next,undefined);
 g.cookies=2000;
 plan=M.purchasePlan(g,run(),{rows:available()});
 assert.equal(plan.next.object,temple);
 temple.amount=1;
 assert.equal(M.purchasePlan(g,run(),{rows:available()}).next.object,luck);
 g.cookies=899;
 plan=M.purchasePlan(g,run(),{rows:available()});
 assert.equal(plan.next,undefined);
 assert.equal(plan.target.object,luck);
});

test('office procurement accounts for the full quantity, available sugar lumps and unbuffed income',()=>{
 const {g,engine}=setup({purchase:'efficient',market:'development',ascension:'settle'});
 const bank=g.Objects.Bank.minigame,cursor=g.Objects.Cursor;
 bank.officeLevel=0;
 bank.offices=[{cost:[100,2]}];
 cursor.amount=100;
 cursor.getPrice=()=>10;
 cursor.getSumPrice=()=>100000;
 g.cookies=1000;
 g.cookiesPs=7000;
 g.unbuffedCps=100;
 g.buffs.Frenzy={multCpS:7};
 cursor.level=2;
 const plan=()=>M.purchasePlan(g,M.execution(g,engine.c));
 assert.equal(plan().unlock,undefined);
 cursor.getSumPrice=()=>2000;
 cursor.level=1;
 assert.equal(plan().unlock,undefined);
 engine.set({lumpManaged:true,lumpManagedMode:'growth',lumpManagedSave:g.fullDate});
 g.Objects.Farm.level=1;
 g.lumps=2;
 assert.equal(plan().unlock,undefined);
 g.Objects.Farm.level=9;
 g.lumps=1;
 assert.equal(plan().unlock,undefined);
 g.lumps=2;
 assert.equal(plan().unlock,'股市办公室');
 assert.equal(plan().next.qty,1);
});

test('scoped one-time targets run ahead of management and return to automatic selection after success',()=>{
 const {g,engine,create}=setup({purchase:'efficient',pantheon:'lineup',ascension:'settle'});
 const lucky=g.Upgrades['Lucky day'],id='u:'+lucky.id;
 g.Objects.Temple.amount=0;
 engine.set({purchaseMode:'plan',target:id});
 assert.notEqual(engine.planPurchase().next?.object,lucky);
 engine.set({purchaseMode:'plan',target:id,purchasePlanSave:g.fullDate});
 const same=create();
 assert.equal(same.planPurchase().target?.object,lucky);
 const other={...g,fullDate:g.fullDate+1};
 assert.equal(M.execution(other,same.c).purchaseMode,'efficient');
 same.purchase();
 assert(lucky.bought);
 assert.equal(same.c.purchasePlanSave,0);
 assert.equal(same.planPurchase().next?.object,g.Objects.Temple);
});

test('Cosmic beginner luck is preserved for an actionable early drop window and released on collection or timeout',()=>{
 const {g,engine}=setup({purchase:'efficient',season:'collection',events:'idle'});
 const secret={id:129,name:'Heavenly chip secret',pool:'',unlocked:1,bought:0,getPrice:()=>11};
 g.UpgradesInStore=[secret];
 g.easterEggs=['Chicken egg'];
 g.season='easter';
 const run=M.execution(g,engine.c);
 const rows=C.purchases(g,run).filter(row=>row.object===secret);
 const until=g.startDate+300000;
 assert.equal(M.purchasePlan(g,run,{rows,now:until-1}).next?.object,secret);
 g.owned.add("Cosmic beginner's luck");
 assert.equal(M.purchasePlan(g,run,{rows,now:until-1}).next,undefined);
 assert.equal(M.purchasePlan(g,run,{rows,now:until}).next?.object,secret);
 g.owned.add('Chicken egg');
 assert.equal(M.purchasePlan(g,run,{rows,now:until-1}).next?.object,secret);
});

test('managed purchase starts a new round without waiting for a distant minigame or bulk order',()=>{
 const {g,engine}=setup({purchase:'efficient',events:'idle',pantheon:'lineup',magic:'combo'},{bulk:100});
 g.ObjectsById.forEach(object=>{object.amount=0;});
 g.BuildingsOwned=0;
 g.cookies=16;
 g.cookiesPs=0;
 g.unbuffedCps=0;
 const run=M.execution(g,engine.c);
 const plan=M.purchasePlan(g,run);
 assert.equal(plan.next.object,g.Objects.Cursor);
 assert.equal(plan.next.qty,1);
 engine.purchase(run);
 assert.equal(g.Objects.Cursor.amount,1);
});

test('full management buys a profitable interim upgrade once without abandoning an imminent savings target',()=>{
 const {g,engine}=setup({purchase:'efficient',ascension:'settle',pantheon:'lineup'});
 g.cookies=1000;
 g.cookiesPs=g.unbuffedCps=100;
 g.Objects.Temple.amount=0;
 g.Objects.Temple.getPrice=()=>3000;
 const target={id:'b:'+g.Objects.Temple.id,price:3000,delta:500,gain:500,eta:20,score:26,auto:true,affordable:false};
 const upgrade={id:'u:1',price:500,delta:50,gain:50,eta:0,score:10,auto:true,affordable:true};
 const run=M.execution(g,engine.c);
 assert.equal(C.purchasePlan(g,run,{rows:[target,upgrade]}).next,undefined);
 const plan=M.purchasePlan(g,run,{rows:[target,upgrade]});
 assert.equal(plan.next,upgrade);
 assert.equal(plan.target.id,target.id);
 assert.equal(plan.bridge,true);
 assert(plan.targetSeconds<target.eta);
 assert.equal(M.purchasePlan(g,run,{rows:[target,upgrade],bridgedTarget:target.id}).next,undefined);
 assert.equal(M.purchasePlan(g,run,{rows:[target,{...upgrade,delta:1}]}).next,undefined);
 assert.equal(M.purchasePlan(g,run,{rows:[target,{...upgrade,blocked:true}]}).next,undefined);
});

test('full management settles known stocks, mature crops and paid wrinklers before the egg, then restarts after a reload',()=>{
 const {g,engine,create,tick}=setup({ascension:'settle',garden:'cycle',market:'development'},
  {protectedTiles:['3,2'],ascendCombo:false},'ascension');
 const bank=g.Objects.Bank.minigame,field=g.Objects.Farm.minigame,crop=field.plants.bakeberry;
 const [known,unknown,foreign]=bank.goodsById;
 known.stock=5;
 known.last=1;
 unknown.stock=2;
 foreign.stock=4;
 const round=[g.fullDate,g.startDate,g.seed].join(':');
 engine.ledger[known.id]={stock:5,cost:9999,round};
 engine.ledger[foreign.id]={stock:4,cost:9999,round:'a different round'};
 engine.historyContext=String(g.startDate)+':0:0:0';
 engine.persistMarket();
 field.plot[2][2]=[crop.id+1,100-1];
 field.plot[2][3]=[crop.id+1,100-1];
 const harvest=field.harvest.bind(field);
 field.harvest=(x,y)=>{harvest(x,y);g.Earn(2e18);};
 const worm={phase:2,type:0,sucked:3e18,hp:3};
 g.wrinklers=[worm];
 let purchases=0,payoutBank;
 const egg=g.Upgrades['Chocolate egg']={id:9999,name:'Chocolate egg',unlocked:1,bought:0,
  getPrice:()=>100,canBuy:()=>true,buy(){
   purchases++;
   g.Spend(this.getPrice());
   payoutBank=g.cookies;
   g.Earn(g.cookies*.05);
   this.bought=1;
   g.owned.add(this.name);
  }};
 for(let n=0;n<6&&worm.hp>0;n++)tick(engine);
 assert.equal(worm.hp,0);
 assert.equal(known.stock,5);
 assert.equal(field.plot[2][2][0],0);
 assert.equal(field.plot[2][3][0],crop.id+1);
 assert.equal(purchases,0);
 const resumed=create();
 resumed.setPaused(true);
 tick(resumed);
 assert.equal(purchases,0);
 resumed.setPaused(false);
 tick(resumed);
 assert.equal(purchases,0);
 worm.phase=0;
 g.Earn(worm.sucked);
 bank.goodsById[known.id].last=0;
 const beforeStock=g.cookies;
 tick(resumed);
 assert(g.cookies>beforeStock);
 assert.equal(known.stock,0);
 assert.equal(unknown.stock,2);
 assert.equal(foreign.stock,4);
 const beforeEgg=g.cookies;
 tick(resumed);
 assert(egg.bought);
 assert.equal(payoutBank,beforeEgg);
 assert.equal(g.OnAscend,0);
 const finalEngine=create();
 for(let i=0;i<20&&g.resets===0;i++)tick(finalEngine);
 assert.equal(g.resets,1);
 assert.equal(purchases,1);
});

test('round settlement respects blocked eggs, reserve, frozen crops and bounded waits for market ticks',()=>{
 const {g,engine,tick}=setup({ascension:'settle',garden:'cycle',market:'development'},
  {ascendCombo:false,blocked:['u:9999']},'ascension');
 const bank=g.Objects.Bank.minigame,good=bank.goodsById[0];
 const field=g.Objects.Farm.minigame,crop=field.plants.bakeberry;
 field.freeze=true;
 field.plot[2][2]=[crop.id+1,99];
 good.stock=1;
 good.last=1;
 bank.secondsPerTick=1;
 engine.historyContext=String(g.startDate)+':0:0:0';
 engine.ledger[good.id]={stock:1,cost:30,round:[g.fullDate,g.startDate,g.seed].join(':')};
 const egg=g.Upgrades['Chocolate egg']={id:9999,name:'Chocolate egg',unlocked:1,bought:0,
  getPrice:()=>g.cookies*.07,canBuy:()=>true,buy(){throw Error('egg must not be purchased');}};
 const run=M.execution(g,engine.c);
 assert.equal(M.chocolateEggPlan(g,run),null);
 assert.equal(M.chocolateEggPlan(g,{...run,blocked:[]}),null);
 egg.getPrice=()=>100;
 assert.equal(M.chocolateEggPlan(g,{...run,blocked:[],reserveMode:'custom',reserve:g.cookies}),null);
 for(let i=0;i<4&&!engine.ascentJob()?.marketUntil;i++)tick(engine);
 assert.match(engine.states.ascension,/等待下一次股市报价/);
 for(let i=0;i<9&&g.OnAscend===0;i++)tick(engine);
 assert.equal(g.OnAscend,1);
 assert.equal(good.stock,1);
 assert.equal(field.plot[2][2][0],crop.id+1);
 assert(engine.logs.some(entry=>entry.text.includes('等待期间无法成交')));
});

test('combo mode holds a predicted click buff, stacks it under Frenzy, and has a bounded wait',()=>{
 const {g,engine}=setup({magic:'combo'},{comboWait:30});
 const grimoire=g.Objects['Wizard tower'].minigame;
 grimoire.spells['conjure baked goods']={name:'Conjure Baked Goods',key:'conjure baked goods',costMin:5,costPercent:.1};
 for(let i=0;i<1000&&C.forecast(g,1)[0].effect!=='click frenzy';i++)grimoire.spellsCastTotal++;
 assert.equal(C.forecast(g,1)[0].effect,'click frenzy');
 const run=M.execution(g,engine.c),now=Date.now();
 assert.equal(engine.spellPlan(g,run,now,true).holding,true);
 assert.equal(engine.spellPlan(g,run,now+30001).key,'conjure baked goods');
 g.buffs.Frenzy={multCpS:7};
 assert.equal(engine.spellPlan(g,run,now+5000).key,'hand of fate');
 g.buffs['Click frenzy']={multClick:777};
 assert.equal(engine.spellPlan(g,run,now+5000).holding,true);
 grimoire.getFailChance=()=>1;
 grimoire.spells["haggler's charm"]={name:"Haggler's Charm",key:"haggler's charm",costMin:2,costPercent:.05};
 assert.equal(engine.spellPlan(g,run,now+31000).key,"haggler's charm");
});

test('ascension prep includes more than three milestones within one total budget and honors protection',()=>{
 const {g,engine,tick}=setup({ascension:'cycle'}, {reserveMode:'custom',reserve:50e18},'ascension');
 const cursor=g.Objects.Cursor;
 cursor.getSumPrice=()=>.00012e18;
 const buildings=[g.Objects.Farm,g.Objects.Mine,g.Objects.Temple,g.Objects.Portal];
 for(const [i,object] of buildings.entries()){
  object.amount=46;
  object.tieredAchievs={1:{tier:1,dname:['农场成就','矿坑成就','神庙成就','诡异夸克'][i],won:0}};
  const cost=[.00001e18,.00002e18,.00003e18,.526e18][i];
  object.getSumPrice=()=>cost;
  object.buy=quantity=>{g.Spend(cost);object.amount+=quantity;};
 }
 const {rows,total,budget}=M.ascensionPrep(g,engine.c);
 assert.equal(rows.length,5);
 assert(total<=budget);
 assert(rows.some(row=>row.achievement.dname==='诡异夸克'));
 const protectedPlan=M.ascensionPrep(g,C.config({...engine.c,blocked:['b:'+buildings[3].id]}));
 assert.equal(protectedPlan.rows.length,4);
 const limited=M.ascensionPrep({...g,cookies:50.05e18},engine.c);
 assert(limited.total<=limited.budget&&limited.rows.length<5);
 tick(engine);
 assert.equal(engine.ascentJob().prep.length,4);
 for(let i=0;i<4;i++)tick(engine);
 assert.equal(cursor.amount,200);
 assert.equal(buildings[3].amount,50);
 assert(engine.logs.some(entry=>entry.text.includes('诡异夸克')));
});

function prepareAscensionCombo(config={}){
 const result=setup({ascension:'cycle',magic:'yield',events:'idle'}, {comboWait:30,...config},'ascension');
 const {g}=result,book=g.Objects['Wizard tower'].minigame;
 for(let i=0;i<1000&&C.forecast(g,1)[0].effect!=='click frenzy';i++)book.spellsCastTotal++;
 assert.equal(C.forecast(g,1)[0].effect,'click frenzy');
 return {...result,book};
}

test('automatic ascension reserves one predicted spell, waits for the actual combo, then continues',()=>{
 const {g,engine,book,tick,create}=prepareAscensionCombo();
 book.castSpell=spell=>{
  assert.equal(spell.key,'hand of fate');
  book.spellsCastTotal++;
  g.buffs['Click frenzy']={multClick:777};
  return true;
 };
 tick(engine);
 const {combo}=engine.ascentJob();
 assert.equal(book.spellsCastTotal,combo.index);
 assert.equal(g.OnAscend,0);
 const resumed=create();
 tick(resumed);
 assert.deepEqual(resumed.ascentJob().combo,combo);
 g.buffs.Frenzy={multCpS:7};
 tick(resumed);
 assert.equal(book.spellsCastTotal,combo.index+1);
 tick(resumed);
 assert.equal(g.OnAscend,0);
 delete g.buffs['Click frenzy'];
 tick(resumed);
 tick(resumed);
 assert.equal(g.OnAscend,1);
});

test('ascension proceeds on timeout and can explicitly skip holding for a combo',()=>{
 const {g,engine,book,tick}=prepareAscensionCombo();
 tick(engine);
 const {combo}=engine.ascentJob();
 engine.pulse(combo.until+1);
 engine.pulse(combo.until+1101);
 assert.equal(book.spellsCastTotal,combo.index);
 assert.equal(g.OnAscend,1);
 const immediate=prepareAscensionCombo({ascendCombo:false});
 immediate.tick(immediate.engine);
 immediate.tick(immediate.engine);
 assert.equal(immediate.g.OnAscend,1);
});

test('two automatic rounds survive engine restart and buy a verified plan once',()=>{
 const {g,engine,create,tick}=setup({ascension:'cycle',events:'idle',purchase:'efficient'}, {},'ascension');
 const first=M.ascensionPlan(g,engine.c);
 assert.equal(first.cost,390);
 assert.equal(first.target,390);
 assert.equal(first.gained,741);
 assert(!C.has(g,'Legacy'));
 tick(engine);
 assert.equal(g.Objects.Cursor.amount,200);
 tick(engine);
 assert.equal(g.OnAscend,1);
 assert.equal(g.heavenlyChips,741);
 const resumed=create();
 assert.equal(resumed.leaseGate(),'');
 for(let n=0;n<18&&resumed.ascentJob();n++)tick(resumed);
 assert.equal(g.resets,1);
 assert.equal(g.heavenlyChips,351);
 assert.equal(g.permanentUpgrades[0],g.Upgrades['Kitten helpers'].id);
 assert(!resumed.ascentJob());
 assert(resumed.backups().some(entry=>entry.pin&&entry.label.includes('自动转生前')));
 const next=M.ascensionPlan(g,resumed.c);
 assert.equal(next.cost,1111);
 assert.equal(next.target,760);
 g.cookiesEarned=g.HowManyCookiesReset(1500)-g.cookiesReset;
 assert.equal(M.ascensionPlan(g,resumed.c).ready,undefined);
 g.cookiesEarned=g.HowManyCookiesReset(1501)*1.0000001-g.cookiesReset;
 for(let n=0;n<10&&g.resets<2;n++)tick(resumed);
 tick(resumed);
 assert.equal(g.resets,2);
 assert.equal(g.heavenlyChips,0);
 assert(C.has(g,'Season switcher'));
 assert.equal(resumed.diagnostics().activity.text.includes('已开始下一轮'),true);
 assert.equal(M.execution(g,resumed.c).click,true);
});

test('ascension retries from the original normal save after a reload in heaven',()=>{
 const {g,engine,create,tick}=setup({ascension:'cycle'}, {},'ascension');
 tick(engine);
 tick(engine);
 tick(engine);
 assert(C.has(g,'Legacy'));
 g.OnAscend=0;
 g.heavenlyChips=0;
 g.prestige=0;
 g.owned.delete('Legacy');
 g.Upgrades.Legacy.bought=0;
 const resumed=create();
 for(let n=0;n<20&&resumed.ascentJob();n++)tick(resumed);
 assert.equal(g.resets,1);
 assert.equal(g.heavenlyChips,351);
});

test('a paused 3.0.0 ascent resumes at the permanent slot without buying its upgrades again',()=>{
 const {g,engine,create,tick,storage}=setup({ascension:'cycle'}, {},'ascension');
 for(let n=0;n<12;n++)tick(engine);
 assert.equal(g.OnAscend,1);
 const job=engine.ascentJob();
 assert.equal(job.phase,'buying');
 assert.equal(M.heavenlyBudget(g,job.names).rows.length,0);
 assert.equal(g.heavenlyChips,351);
 assert.equal(Array.isArray(g.UpgradesById),false);
 engine.stopForRecovery('自动转生未继续：(g.UpgradesById || []).filter is not a function');
 const settingsKey='cookie-pilot:settings:v2';
 const settings=JSON.parse(storage.getItem(settingsKey));
 storage.setItem(settingsKey,JSON.stringify({...settings,version:'3.0.0'}));
 const resumed=create();
 tick(resumed);
 assert.equal(g.permanentUpgrades[0],-1);
 assert.equal(g.resets,0);
 resumed.setPaused(false);
 for(let n=0;n<4;n++)tick(resumed);
 assert.equal(g.resets,1);
 assert.equal(g.heavenlyChips,351);
 assert.equal(g.permanentUpgrades[0],g.Upgrades['Kitten helpers'].id);
 assert(!resumed.ascentJob());
});

test('a distant heavenly target allows a growth ascension while retaining saved chips',()=>{
 const {g,engine}=setup({ascension:'cycle'}, {},'ascension');
 for(const item of g.UpgradesByPool.prestige.slice(0,11))item.bought=1;
 g.cookiesReset=g.HowManyCookiesReset(10001);
 g.cookiesEarned=g.HowManyCookiesReset(15002)-g.cookiesReset;
 g.Upgrades['Lasting fortune'].basePrice=50000;
 const plan=M.ascensionPlan(g,engine.c);
 assert.equal(plan.name,'积累声望并保留筹码');
 assert.equal(plan.cost,0);
 assert.deepEqual(plan.names,[]);
 assert.equal(plan.ready,true);
});

test('auto ascent respects the shared pause and refuses to spend after authorization is revoked',()=>{
 const {g,engine,create,tick,storage}=setup({ascension:'cycle'}, {},'ascension');
 tick(engine);
 tick(engine);
 assert.equal(g.OnAscend,1);
 const other=create();
 other.setPaused(true);
 tick(engine);
 assert.equal(g.heavenlyChips,741);
 other.setPaused(false);
 other.set({managed:{saveId:g.fullDate,modes:{}}});
 tick(engine);
 assert.equal(g.heavenlyChips,741);
 assert.equal(g.resets,0);
});

test('ascension does not start when backup fails, in a challenge, or with protected shiny wrinklers',()=>{
 const {g,engine,tick}=setup({ascension:'cycle'}, {},'ascension');
 g.wrinklers=[{type:1,phase:2,hp:3}];
 tick(engine);
 assert.equal(g.OnAscend,0);
 g.wrinklers=[];
 engine.set({challenge:'noClick'});
 tick(engine);
 assert.equal(g.OnAscend,0);
 engine.set({challenge:'none'});
 engine.backup=()=>{throw Error('模拟存储失败');};
 tick(engine);
 assert.equal(g.OnAscend,0);
 assert.equal(engine.paused,true);
 assert.match(engine.diagnostics().failure.text,/模拟存储失败/);
});

test('Godzamok recovery restores the same run after reload without repeating the sale',()=>{
 const {g,engine,create,tick}=setup({}, {godzamok:true,godzamokBuildings:['2','3'],godzamokSell:2});
 g.hasGod=()=>1;
 g.buffs['Click frenzy']={multClick:777};
 const original=g.ObjectsById.map(o=>o.amount);
 engine.godzamok();
 assert.equal(engine.rebuy.length,1);
 assert.equal(g.ObjectsById[3].amount,original[3]-2);
 // The native save may predate the first repayment.
 g.ObjectsById[2].amount=original[2]-2;
 const resumed=create();
 tick(resumed);
 assert.equal(g.ObjectsById[2].amount,original[2]);
 tick(resumed);
 assert.equal(g.ObjectsById[3].amount,original[3]);
 assert.equal(resumed.rebuy.length,0);
 const cash=g.cookies;
 resumed.godzamok();
 assert.equal(g.cookies,cash);
});

test('research confirms One mind only for its save-scoped profile and honors season and shiny protection',()=>{
 const {g,engine}=setup({research:'safe'});
 const prior=['Bingo center/Research facility','Specialized chocolate chips','Designer cocoa beans','Ritual rolling pins','Underworld ovens'];
 prior.forEach(name=>g.owned.add(name));
 const oneMind=g.Upgrades['One mind'];
 assert.equal(M.researchPlan(g,engine.c).upgrade,undefined);
 const original=oneMind.buy;
 oneMind.buy=function(confirm){
  assert.equal(confirm,1);
  return original.call(this);
 };
 const set=mode=>engine.set({managed:{saveId:g.fullDate,modes:{research:mode}}});
 set('one-mind');
 engine.research();
 assert(C.has(g,'One mind'));
 ['Exotic nuts','Communal brainsweep','Arcane sugar','Elder Pact'].forEach(name=>g.owned.add(name));
 set('pledge');
 g.elderWrath=3;
 g.Upgrades['Elder Pledge']={id:900,name:'Elder Pledge',unlocked:true,getPrice:()=>1};
 assert.match(M.researchPlan(g,engine.c).reason,/闪光/);
 g.wrinklers=[];
 g.season='halloween';
 g.halloweenDrops=['Unowned cookie'];
 assert.match(M.researchPlan(g,engine.c).reason,/万圣节/);
 g.season='';
 assert.equal(M.researchPlan(g,engine.c).upgrade.name,'Elder Pledge');
});
