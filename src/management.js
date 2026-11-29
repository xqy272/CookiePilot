/* Cookie Pilot · MIT · read-only plans for sustained gameplay. */
(function(root,factory){
 const common=typeof module==='object'&&module.exports;
 const api=factory(common?require('./core.js'):root.CookiePilotCore2);
 if(common)module.exports=api;
 else root.CookiePilotManagement=api;
})(globalThis,function(C){
'use strict';

const ruleOwners={
 click:'events',golden:'events',wrath:'events',deer:'events',fortune:'events',
 purchase:'purchase',harvest:'garden',plant:'garden',cast:'magic',pantheon:'pantheon',
 trade:'market',dragon:'dragon',pet:'dragon',aura:'dragon',season:'season',wrinkler:'wrinklers',research:'research'
};
const moduleForRule=rule=>ruleOwners[rule]||'';
const configured=c=>Object.keys(c.managed.modes).length>0;
const modes=(g,c)=>g?.fullDate===c.managed.saveId?c.managed.modes:{};
const autoAscension=mode=>mode==='cycle'||mode==='settle';
const pending=c=>configured(c)||C.AUTO.some(rule=>c[rule]);
function active(g,c){
 const run=execution(g,c);
 const managed=modes(g,c);
 return C.AUTO.some(rule=>run[rule])||!!managed.ascension||!!managed.research;
}
function owner(g,c,rule){
 const id=ruleOwners[rule],active=modes(g,c);
 if(active[id])return id;
 if(active.season&&['deer','golden','wrinkler'].includes(rule)&&seasonActivity(g,rule))return'season';
 return'';
}
function seasonActivity(g,rule){
 if(rule==='deer')return g.season==='christmas'&&missingDrops(g,g.reindeerDrops).length>0;
 if(g.season==='easter')return missingDrops(g,g.easterEggs).length>0;
 return rule==='wrinkler'&&g.season==='halloween'&&missingDrops(g,g.halloweenDrops).length>0;
}
function wrinklerMode(g,c){
 const m=modes(g,c);
 if(m.research==='seasonal'&&m.season&&seasonActivity(g,'wrinkler'))return'drops';
 return m.wrinklers||(m.season&&seasonActivity(g,'wrinkler')?'drops':'');
}
function execution(g,c){
 if(c.purchaseMode==='plan'&&c.purchasePlanSave&&c.purchasePlanSave!==g?.fullDate){
  c={...c,purchaseMode:'efficient',target:''};
 }
 const m=modes(g,c);
 if(!Object.keys(m).length)return c;
 const planned=c.purchaseMode==='plan'&&c.purchasePlanSave===g.fullDate&&c.target;
 return{...c,
  ...(m.events?{click:true,clickMode:m.events==='burst'?'buff':'always',golden:true,deer:true,fortune:true,wrath:false}:{}),
  ...(m.purchase?{purchase:true,...(planned?{}:{purchaseMode:'efficient',target:'',bridgePurchase:false})}:{}),
  ...(m.garden?{harvest:true,plant:true,gardenMode:'seeds'}:{}),
  ...(m.magic?{cast:true}:{}),
  ...(m.pantheon?{pantheon:true,gods:c.managed.gods||[-1,-1,-1]}:{}),
  ...(m.market?{trade:true,marketThresholds:{}}:{}),
  ...(m.dragon?{dragon:true,pet:true,aura:m.dragon==='develop'||c.aura}:{}),
  ...(m.season?{season:true,deer:seasonActivity(g,'deer')||!!m.events||c.deer,
   golden:seasonActivity(g,'golden')||!!m.events||c.golden}:{}),
  ...(wrinklerMode(g,c)?{wrinkler:true,protectShiny:true}:{})
 };
}

function pantheonLineup(g,c){
 const m=C.mini(g,'Temple'),advice=C.pantheonAdvice(g,c);
 if(!m||!advice)return null;
 const lineup=[...m.slot];
 const candidates=advice.gods.filter(id=>id>=0&&!lineup.includes(id));
 return lineup.map(id=>id>=0?id:candidates.shift()??-1);
}
function nearPurchase(g,c,managed){
 const canImprove=g.ascensionMode!==1&&!['noUpgrade','both'].includes(c.challenge);
 const nearby=[];
 for(const item of C.LUMP_UNLOCKS){
  const object=g.Objects?.[item.building];
  if(object?.amount===0&&(canImprove||object.level>0)&&
     (C.managesLumps(g,c)||item.rules.some(rule=>managed[moduleForRule(rule)]))){
   nearby.push({object,target:1,label:item.feature,minigame:true});
  }
 }
 const office=canImprove&&managed.market==='development'&&officeTarget(g,c);
 if(office){
  const level=office.object.level,lumps=C.lumpBalance(g),keep=C.lumpBudget(g,c,office.object,office.level).reserve;
  const required=(office.level-level)*(office.level+level+1)/2;
  const sugar=C.managesLumps(g,c)&&c.lumpManagedMode==='growth'&&lumps!==null&&lumps-keep>=required?
   C.lumpRoutePlan(g,c):null;
  if(level>=office.level||sugar&&(!sugar.choice||sugar.choice.buildingId===office.object.id)){
   nearby.push(office);
  }
 }
 const dragon=canImprove&&managed.dragon&&C.has(g,'A crumbly egg')&&dragonTrainingTarget(g,c,managed.dragon);
 if(dragon)nearby.push(dragon);
 const goals=[];
 for(const {object,target,label,minigame} of nearby){
  const goal=C.buildingPurchase(g,c,object,target-object.amount);
  if(!goal||goal.blocked)continue;
  const seconds=C.purchaseDelay(g,c,goal,null,true);
  if(seconds>120)continue;
  const step=goal.qty>c.bulk?C.buildingPurchase(g,c,object,c.bulk):goal;
  if(step)goals.push({goal,step,seconds,unlock:label,minigame:!!minigame});
 }
 return goals.sort((a,b)=>Number(b.minigame)-Number(a.minigame)||a.seconds-b.seconds||a.goal.price-b.goal.price)[0];
}
function keepingDropBonus(g,c,now=Date.now()){
 const managed=modes(g,c);
 if(!managed.purchase||!managed.season||c.purchaseMode!=='efficient'||
    !C.has(g,"Cosmic beginner's luck")||C.has(g,'Heavenly chip secret')||
    !(g.startDate>0&&now>=g.startDate&&now-g.startDate<300000))return false;
 const worms=wrinklerMode(g,c)&&(g.elderWrath>0||g.wrinklers?.some(w=>w.type!==1&&w.phase>0));
 if(g.season==='halloween')return !!worms&&missingDrops(g,g.halloweenDrops).length>0;
 if(g.season==='easter')return (!!worms||c.golden&&!C.veil(g,c))&&missingDrops(g,g.easterEggs).length>0;
 return g.season==='christmas'&&c.deer&&!C.veil(g,c)&&missingDrops(g,g.reindeerDrops).length>0;
}
function purchasePlan(g,c,options={}){
 const managed=modes(g,c);
 if(!managed.purchase||c.purchaseMode!=='efficient'||!C.ready(g))return C.purchasePlan(g,c,options);
 const deferred=keepingDropBonus(g,c,options.now??Date.now());
 const available=row=>!deferred||row.object?.name!=='Heavenly chip secret';
 const rows=(options.rows??C.purchases(g,c)).filter(available);
 let plan=C.purchasePlan(g,c,{rows,preferFunctions:false});
 if(g.buyMode===-1||c.holdCombo&&C.clickBuff(g))return plan;
 if(!plan.next&&c.bulk>1&&g.BuildingsOwned<20){
  plan=C.purchasePlan(g,c,{rows:C.purchases(g,{...c,bulk:1}).filter(available),preferFunctions:false});
 }
 const near=nearPurchase(g,c,managed);
 const refill=C.passiveIncome(g,true);
 const strategic=!near&&refill>0&&!C.veil(g,c)&&rows
  .filter(row=>row.functionPriority>0&&!row.gain&&C.canAutoPurchase(c,row))
  .map(row=>({row,seconds:C.purchaseDelay(g,c,row,null,true),recovery:row.price/refill}))
  .filter(({seconds,recovery})=>seconds+recovery<=Math.min(120,plan.target?.score??Infinity))
  .sort((a,b)=>a.seconds+a.recovery-b.seconds-b.recovery||b.row.functionPriority-a.row.functionPriority)[0];
 const target=near?.goal||strategic?.row||plan.target;
 const before=target?C.purchaseDelay(g,c,target,null,true):0;
 const optionsNow=rows.filter(row=>row.id!==target?.id&&row.affordable&&C.canAutoPurchase(c,row)).map(row=>({
  row,after:target?C.purchaseDelay(g,c,target,row,true):0
 }));
 const bridge=target&&managed.ascension==='settle'&&options.bridgedTarget!==target.id&&optionsNow
  .filter(({row,after})=>row.delta>0&&after+1<before).sort((a,b)=>a.after-b.after||a.row.price-b.row.price)[0];
 if(bridge)return{target,next:bridge.row,bridge:true,seconds:0,targetSeconds:bridge.after,funding:near?.goal,unlock:near?.unlock,
  detail:'缩短'+(near?.unlock||target.name)+'的预计等待 · '+(Number.isFinite(before)?C.time(before)+' → ':'')+C.time(bridge.after)};
 const quick=optionsNow.filter(({row,after})=>{
  if(!(row.functionPriority>0)||C.veil(g,c)&&!row.delta)return false;
  const cheap=row.price<=Math.max(0,g.cookies-row.keep)*.05||row.price<=30*refill;
  return !target||cheap&&Number.isFinite(after)&&
   (after<=before||row.delta>0&&after<=before+1&&row.price<=row.delta/Math.max(1,C.cpsBuff(g)));
 }).sort((a,b)=>a.after-b.after||a.row.pp-b.row.pp||b.row.functionPriority-a.row.functionPriority||a.row.price-b.row.price)[0];
 if(quick)return{target:quick.row,next:quick.row,seconds:0,funding:near?.goal,unlock:near?.unlock,
  detail:'关键功能升级 · 当前预算允许提前购买'};
 if(near){
  const {goal,step,seconds,unlock}=near;
  return{target:step,funding:goal,next:step.affordable?step:undefined,
   seconds:step.affordable?0:C.purchaseDelay(g,c,step,null,true),unlock,
   detail:'准备'+unlock+' · '+(seconds>0?'整步预计 '+C.time(seconds):'预算已足')+
    (goal.qty>step.qty?' · 还需 '+goal.qty+' 个':'')};
 }
 if(strategic){
  const {row,seconds}=strategic;
  return{target:row,next:row.affordable?row:undefined,seconds,
   detail:row.affordable?'功能升级 · 花费可由当前产量短时间补回':'为功能升级预留预算 · 约 '+C.time(seconds)};
 }
 if(!plan.target&&deferred)return{reason:'保留开局掉落加成 · 掉落结束或开局满 5 分钟后恢复声望采购'};
 return plan;
}

function spellPlan(g,c,lastCast,now=Date.now(),holdSince=now){
 const m=C.mini(g,'Wizard tower');
 if(!m)return{reason:'巫师塔升至 1 级解锁魔法书'};
 if(C.veil(g,c))return{reason:'面纱保护中'};
 const roll=C.rng(String(g.seed)+'/'+m.spellsCastTotal)();
 const known=(key)=>m.spells[key];
 const success=(key)=>known(key)&&roll<1-m.getFailChance(known(key));
 const hand='hand of fate',conjure='conjure baked goods',charm="haggler's charm";
 const burst=C.cpsBuff(g)>=7||C.clickBuff(g);
 const combo=modes(g,c).magic==='combo';
 const forecast=(burst||combo)&&success(hand)?C.forecast(g,1)[0]:null;
 const handAffordable=known(hand)&&m.getSpellCost(known(hand))+c.magicReserve<=m.magicM;
 if(combo&&forecast?.effect==='click frenzy'&&!forecast.fail&&handAffordable){
  if(C.cpsBuff(g)>=7&&!C.clickBuff(g)){
   return{...C.castPlan(g,{...c,spell:hand,castCondition:'frenzy',maxFail:100,prediction:false},lastCast,now),
    key:hand,detail:'生产狂热叠加点击狂热'};
  }
  const seconds=Math.max(0,c.comboWait-(now-holdSince)/1000);
  if(seconds>0)return{seconds,reason:'保留命运之手与魔力，等待生产狂热',holding:true};
 }
 let key,reason;
 if(burst&&forecast?.good&&!forecast.fail&&handAffordable&&!(combo&&forecast.effect==='click frenzy'&&C.clickBuff(g))){
  key=hand;
  reason='叠加当前增益，收取本次召唤的金饼干';
 }else if(success(conjure)&&m.getSpellCost(known(conjure))+c.magicReserve<=m.magicM){
  key=conjure;
  reason='预测成功，召唤饼干收益';
 }else if(known(charm)){
  key=charm;
  reason='推进法术序列'+(success(charm)?'，升级价格降低 2%（1 分钟）':'，升级价格上涨 2%（1 小时）');
 }else return{reason:'等待可用的低风险法术'};
 return{...C.castPlan(g,{...c,spell:key,maxFail:100,castCondition:'mana',prediction:false},lastCast,now),key,detail:reason};
}

const heavenlyRoutes=[
 {name:'首转基础',upgrades:['Legacy','Heavenly cookies','Heralds','How to bake your dragon','Heavenly luck',
  'Permanent upgrade slot I','Tin of british tea biscuits','Box of macarons','Box of brand biscuits','Tin of butter cookies']},
 {name:'解锁季节',upgrades:['Season switcher']},
 {name:'延长黄金饼干与加快研究',upgrades:['Lasting fortune','Persistent memory','Starter kit']},
 {name:'第二永久栏与开局建筑',upgrades:['Permanent upgrade slot II','Starter kitchen','Decisive fate']},
 {name:'生产折扣与协同',upgrades:['Kitten angels','Divine bakeries','Synergies Vol. I']},
 {name:'第三永久栏与高级协同',upgrades:['Permanent upgrade slot III','Synergies Vol. II']},
 {name:'黄金事件与糖块收益',upgrades:['Distilled essence of redoubled luck','Sugar baking']},
 {name:'第四永久栏',upgrades:['Permanent upgrade slot IV']},
 {name:'第五永久栏',upgrades:['Permanent upgrade slot V']},
 {name:'幸运新闻',upgrades:['Fortune cookies']},
 {name:'龙收藏',upgrades:['Pet the dragon']}
];
function heavenlyBudget(g,names,c){
 const rows=[],priced=new Set(),visiting=new Set();
 let cost=0,error='';
 function add(name){
  if(error||priced.has(name))return;
  const upgrade=g.Upgrades?.[name];
  if(!upgrade||upgrade.pool!=='prestige'||visiting.has(name)){
   error='无法核对天堂升级及其前置：'+name;
   return;
  }
  if(upgrade.bought||C.has(g,name))return;
  visiting.add(name);
  for(const parent of upgrade.parents||[]){
   if(parent===-1)continue;
   if(typeof parent==='string')add(parent);
   else if(parent?.name)add(parent.name);
   else error='无法核对 '+name+' 的前置';
  }
  visiting.delete(name);
  const price=upgrade.getPrice?.()??upgrade.basePrice;
  if(!Number.isSafeInteger(price)||price<0||upgrade.isVaulted?.()||g.vault?.includes(upgrade.id)||
     c?.blocked.includes('u:'+upgrade.id)||upgrade.showIf){
   error='天堂升级价格、保护或出现条件需确认：'+(upgrade.dname||name);
   return;
  }
  priced.add(name);
  rows.push({name,upgrade,price});
  cost+=price;
  if(!Number.isSafeInteger(cost))error='天堂升级总价超出可验证范围';
 }
 for(const name of names)add(name);
 return{rows,cost,error};
}
const heavenlyGrowth=[
 ['Sugar crystal cookies',8],['Divine discount',5],['Divine sales',5],['Five-finger discount',6],
 ['Kitten wages',8],['Cat ladies',7],
 ['Aura gloves',8,'events'],['Luminous gloves',6,'events'],
 ['Halo gloves',6,'events'],['Residual luck',6,'events'],
 ['Starsnow',6,'season'],['Starspawn',6,'season'],['Starterror',6,'season'],['Starlove',5,'season'],
 ['Keepsakes',8,'season'],["Cosmic beginner's luck",6,'season'],
 ['Unholy bait',7,'wrinklers'],['Sacrilegious corruption',7,'wrinklers'],['Elder spice',6,'wrinklers'],
 ['Diabetica Daemonicus',7,'lumps'],['Sucralosia Inutilis',7,'lumps'],['Sugar aging process',7,'lumps'],
 ['Box of maybe cookies',4],['Box of not cookies',4],['Box of pastries',4]
];
function nextHeavenly(g,c,available){
 const mode=modes(g,c),remaining=heavenlyRoutes.filter(step=>
  step.upgrades.some(name=>!C.has(g,name)&&!g.Upgrades?.[name]?.bought));
 if(mode.ascension!=='settle')return remaining[0];
 const foundation=remaining.find(step=>heavenlyRoutes.indexOf(step)<2&&!heavenlyBudget(g,step.upgrades,c).error);
 if(foundation)return foundation;
 const options=[...remaining.map(step=>({...step,value:9})),...heavenlyGrowth.filter(([name])=>g.Upgrades?.[name])
  .map(([name,value,tag])=>({name:g.Upgrades[name].dname||name,upgrades:[name],
   value:value+(tag==='lumps'?Number(C.managesLumps(g,c))*4:tag&&mode[tag]?4:0)}))];
 const candidates=options.map(option=>({...option,...heavenlyBudget(g,option.upgrades,c)}))
  .filter(option=>!option.error&&option.rows.length)
  .sort((a,b)=>b.value/(1+Math.log10(1+b.cost))-a.value/(1+Math.log10(1+a.cost))||a.cost-b.cost);
 const chosen=candidates.find(option=>option.cost<=available);
 if(!chosen)return candidates.sort((a,b)=>a.cost-b.cost)[0];
 const upgrades=[...chosen.upgrades];
 const labels=[chosen.name];
 let size=chosen.rows.length;
 for(const option of candidates){
  if(option===chosen||labels.length>=4)continue;
  const combined=[...upgrades,...option.upgrades],budget=heavenlyBudget(g,combined,c);
  if(budget.error||budget.cost>available||budget.rows.length<=size)continue;
  upgrades.push(...option.upgrades);
  labels.push(option.name);
  size=budget.rows.length;
 }
 return{name:labels.join('、'),upgrades};
}
function ascensionPlan(g,c){
 const gained=C.prestige(g),balance=C.num(g.heavenlyChips),available=balance+gained;
 if(g.ascensionMode||g.nextAscensionMode||c.challenge!=='none')return{gained,available,reason:'挑战保护：暂停自动转生'};
 const route=nextHeavenly(g,c,available);
 if(!route&&modes(g,c).ascension==='settle'){
  return{gained,available,names:[],rows:[],cost:0,reason:'继续本轮经营 · 暂无可验证的天堂升级目标'};
 }
 const names=route?.upgrades||[];
 const {rows,cost,error}=heavenlyBudget(g,names,c);
 const base=Math.floor(C.num(g.HowMuchPrestige?.(g.cookiesReset)));
 const floor=Math.max(1,Math.ceil(C.num(c.ascendTarget)));
 const direct=Math.max(floor,cost-balance,route?0:Math.ceil(base*.25));
 const bridge=!!(route&&!error&&base>=10000&&direct>=base*2&&gained<=direct*.75);
 const target=bridge?Math.max(floor,Math.ceil(base*.5)):direct;
 const cookiesAt=g.HowManyCookiesReset?.(base+target);
 const deficit=Number.isFinite(cookiesAt)?Math.max(0,cookiesAt-C.num(g.cookiesReset)-C.num(g.cookiesEarned)):null;
 const income=Math.max(0,C.num(g.unbuffedCps,g.cookiesPs)*(1-C.num(g.cpsSucked)));
 const seconds=deficit!=null&&income>0?deficit/income:Infinity;
 const name=bridge?'积累声望并保留筹码':route?.name||'继续积累声望';
 const result={name,names:bridge?[]:names,rows:bridge?[]:rows,cost:bridge?0:cost,gained,available,target,seconds,deficit};
 if(error)return{...result,reason:error};
 if(gained<target)return{...result,reason:'等待 '+name+' · 新增声望 '+C.fmt(gained,0)+' / '+C.fmt(target,0)};
 if(C.clickBuff(g))return{...result,reason:'等待本次点击爆发结束'};
 if(c.protectShiny&&g.wrinklers?.some(w=>w.type===1&&w.phase>0))return{...result,reason:'检测到闪光皱纹虫，等待玩家处理'};
 return{...result,ready:true,reason:'已达 '+name+' · 可以备份并自动转生'};
}
function ascensionCombo(g,c,lastCast,now=Date.now()){
 if(!c.ascendCombo||!modes(g,c).magic||!c.cast||!c.click||!c.golden)return null;
 const forecast=C.forecast(g,1)[0];
 if(forecast?.effect!=='click frenzy'||forecast.fail)return null;
 const key='hand of fate';
 const plan=C.castPlan(g,{...c,spell:key,castCondition:'mana',maxFail:100,prediction:false},lastCast,now);
 return plan.spell?{...plan,key,index:forecast.index,detail:'转生前 · 生产狂热叠加点击狂热'}:null;
}
// The game quotes the rounded sum but rounds each individual purchase.
const ascensionPrepCost=(object,quantity)=>object.getSumPrice?.(quantity)+quantity-1;
function ascensionPrep(g,c){
 const budget=Math.max(0,g.cookies-C.reserve(g,c))*.01;
 const candidates=[];
 for(const object of g.ObjectsById||[]){
  if(object.locked||c.blocked.includes('b:'+object.id))continue;
  const milestones=Object.values(object.tieredAchievs||{}).map(achievement=>({
   achievement,goal:g.Tiers?.[achievement.tier]?.achievUnlock
  }));
  if(object.name==='Cursor')milestones.push({achievement:g.Achievements?.['The Digital'],goal:200});
  const next=milestones.filter(({achievement,goal})=>achievement&&!achievement.won&&goal>object.amount&&
   goal<=c.maxBuilding&&goal-object.amount<=25).sort((a,b)=>a.goal-b.goal)[0];
  if(!next)continue;
  const quantity=next.goal-object.amount,cost=ascensionPrepCost(object,quantity);
  if(Number.isFinite(cost)&&cost>=0&&cost<=budget){
   candidates.push({object,quantity,cost,goal:next.goal,achievement:next.achievement});
  }
 }
 const rows=[];
 let total=0;
 for(const candidate of candidates.sort((a,b)=>a.cost-b.cost)){
  if(total+candidate.cost>budget)break;
  rows.push(candidate);
  total+=candidate.cost;
 }
 return {rows,total,budget};
}
function permanentSlots(g){
 const slots=g.permanentUpgrades||[];
 const upgrades=g.UpgradesById||{};
 const eligible=Object.values(upgrades).filter(u=>u?.bought&&u.unlocked&&!u.noPerm&&
  (u.pool===''||u.pool==='cookie')&&u.kitten);
 const owned=eligible.sort((a,b)=>b.basePrice-a.basePrice||b.id-a.id);
 for(const [slot,suffix] of ['I','II','III','IV','V'].entries()){
  if(!C.has(g,'Permanent upgrade slot '+suffix))continue;
  const existing=upgrades[slots[slot]];
  const upgrade=owned.find(u=>!slots.includes(u.id));
  if(upgrade&&(!existing||existing.kitten&&upgrade.basePrice>existing.basePrice))return{slot,upgrade};
 }
 return null;
}

const researchChain=['Bingo center/Research facility','Specialized chocolate chips','Designer cocoa beans',
 'Ritual rolling pins','Underworld ovens','One mind','Exotic nuts','Communal brainsweep','Arcane sugar','Elder Pact'];
function halloweenResearchNeeded(g,c){
 if(!modes(g,c).season||!missingDrops(g,g.halloweenDrops).length||C.has(g,'Elder Covenant'))return false;
 const trigger=g.Upgrades?.[g.seasons?.halloween?.trigger];
 return g.season==='halloween'||!!trigger?.unlocked&&!upgradeProtected(g,c,trigger)&&
  C.num(g.seasonUses)<c.managed.seasonLimit;
}
function researchPlan(g,c){
 const mode=modes(g,c).research;
 if(!mode)return{reason:'研究托管已关闭'};
 if(g.ascensionMode===1||['noUpgrade','both'].includes(c.challenge))return{reason:'挑战保护：暂停研究采购'};
 if(c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓研究采购'};
 const firstStage=C.has(g,'One mind');
 const length=mode==='seasonal'?(firstStage?7:halloweenResearchNeeded(g,c)?6:5):
  mode==='safe'?5:mode==='one-mind'?6:researchChain.length;
 let name=researchChain.slice(0,length).find(key=>!C.has(g,key));
 if(!name&&mode==='pledge'){
  if(!g.elderWrath||g.pledgeT>0)return{reason:'安抚生效，等待老太婆恢复愤怒'};
  if(g.wrinklers?.some(w=>w.type===1&&w.phase>0))return{reason:'闪光皱纹虫保护：暂缓安抚'};
  const halloweenMissing=missingDrops(g,g.halloweenDrops).length>0;
  const trigger=g.Upgrades?.[g.seasons?.halloween?.trigger];
  const canSwitch=modes(g,c).season&&trigger?.unlocked&&!trigger.isVaulted?.()&&C.num(g.seasonUses)<c.managed.seasonLimit;
  if(halloweenMissing&&(g.season==='halloween'||canSwitch)){
   return{reason:'等待万圣节皱纹虫掉落'};
  }
  name='Elder Pledge';
 }
 if(!name)return{reason:mode==='seasonal'?(firstStage?'第一阶段与奇异坚果已完成 · 保留当前末日阶段':
  '前置研究已完成，等待万圣节收藏条件'):'已完成设定的研究阶段'};
 const upgrade=g.Upgrades?.[name];
 const display=upgrade?.dname||name;
 if(!upgrade?.unlocked||upgrade.bought)return{reason:'等待解锁 '+display,seconds:g.researchT>0?g.researchT/(g.fps||30):undefined};
 if(upgradeProtected(g,c,upgrade))return{reason:'已保护 '+display};
 const cost=upgrade.getPrice?.(),gap=cost+C.reserve(g,c)-g.cookies;
 if(!Number.isFinite(cost)||cost<0)return{reason:'无法核对 '+display+' 的价格'};
 const quote={key:name,title:'研究 · '+display,cost};
 if(gap>0)return{quote,reason:'等待 '+display+' · 缺 '+C.fmt(gap)+' 饼干'};
 return{upgrade,cost,quote,reason:(name==='Elder Pledge'?'购买安抚 · ':'采购研究 · ')+display};
}

const recipesByGarden=new WeakMap();
function gardenRecipes(m){
 const plants=Object.values(m.plants);
 const unlocked=plants.filter(plant=>plant.unlocked&&plant.plantable!==false);
 const signature=plants.map(plant=>plant.unlocked?'1':'0').join('');
 const cached=recipesByGarden.get(m);
 if(cached?.signature===signature)return cached.recipes;
 const recipes=[],counts=Object.fromEntries(plants.map(plant=>[plant.key,0]));
 function collect(parents){
  for(const [key,chance] of m.getMuts(counts,counts)){
   if(!m.plants[key]||m.plants[key].unlocked||chance<=0)continue;
   if(recipes.some(recipe=>recipe.key===key&&recipe.chance>=chance&&
      recipe.parents.every(([plant,n])=>counts[plant.key]>=n)))continue;
   recipes.push({key,chance,parents});
  }
 }
 for(const a of unlocked){
  for(let n=1;n<=8;n++){
   counts[a.key]=n;
   collect([[a,n]]);
  }
  counts[a.key]=0;
 }
 for(const [i,a] of unlocked.entries()){
  for(const b of unlocked.slice(i+1)){
   for(let n=1;n<8;n++){
    counts[a.key]=n;
    for(let j=1;j+n<=8;j++){
     counts[b.key]=j;
     collect([[a,n],[b,j]]);
    }
   }
   counts[a.key]=counts[b.key]=0;
  }
 }
 recipesByGarden.set(m,{signature,recipes});
 return recipes;
}

function breedLayout(info,protectedTiles){
 const {m,cells}=info;
 const open=cells.filter(tile=>tile.unlocked);
 const empty=open.filter(tile=>!tile.p&&!protectedTiles.includes(tile.key));
 const step=Math.max(1,m.stepT);
 const recipes=empty.length?gardenRecipes(m):[];
 let best=null;
 for(const center of empty){
  const neighbors=open.filter(tile=>tile!==center&&Math.abs(tile.x-center.x)<=1&&Math.abs(tile.y-center.y)<=1);
  const vacant=empty.filter(tile=>neighbors.includes(tile));
  for(const recipe of recipes){
   const parents=[];
   let available=true;
   let vacancies=0;
   for(const [plant,count] of recipe.parents){
    const planted=neighbors.filter(tile=>tile.p===plant).sort((a,b)=>a.eta-b.eta||b.death-a.death).slice(0,count);
    parents.push(...planted);
    for(let i=planted.length;i<count;i++){
     const tile=vacant[vacancies++];
     if(!tile){available=false;break;}
     const factor=C.num(m.plotBoost?.[tile.y]?.[tile.x]?.[0],1);
     const rate=(plant.ageTick+plant.ageTickR/2)*factor;
     parents.push({...tile,p:plant,eta:plant.mature/Math.max(rate,.001)*step,death:Infinity,plant});
    }
    if(!available)break;
   }
   if(!available)continue;
   const eta=Math.max(...parents.map(tile=>tile.eta));
   if(parents.some(tile=>tile.death<=eta))continue;
   const counts=Object.fromEntries(Object.keys(m.plants).map(key=>[key,0]));
   for(const tile of neighbors)if(tile.p&&tile.death>eta)counts[tile.p.key]++;
   for(const tile of parents)if(tile.plant)counts[tile.plant.key]++;
   const mature={...counts};
   for(const tile of neighbors)if(tile.p&&tile.death>eta&&tile.eta>eta)mature[tile.p.key]--;
   const chance=m.getMuts(counts,mature).find(([key])=>key===recipe.key)?.[1];
   if(!chance)continue;
   const missing=parents.filter(tile=>tile.plant).map(tile=>({...tile,delay:Math.max(0,eta-tile.eta),cost:m.getCost(tile.plant)}));
   const cost=missing.reduce((sum,tile)=>sum+tile.cost,0);
   if(!Number.isFinite(cost)||cost<0)continue;
   const score=eta/step+1/chance+missing.length;
   if(!best||score<best.score||score===best.score&&cost<best.cost)best={...recipe,center,eta,missing,cost,score};
  }
 }
 return{empty,best};
}

const gardenDrops=[
 ['bakerWheat','Wheat slims'],['elderwort','Elderwort biscuits'],['bakeberry','Bakeberry cookies'],
 ['duketater','Duketater cookies'],['greenRot','Green yeast digestives'],['drowsyfern','Fern tea'],['ichorpuff','Ichor syrup']
];
const gardenCrops=[
 ['bakeberry',1800,.03],['queenbeet',3600,.04],['duketater',7200,.08],
 ['chocoroot',180,.03],['whiteChocoroot',180,.03]
];
function finishGarden(g,c){
 const mode=modes(g,c).garden;
 const info=mode&&C.garden(g);
 if(!info||info.m.freeze)return null;
 const tile=info.cells.find(tile=>{
  if(!tile.unlocked||!tile.mature||c.protectedTiles.includes(tile.key))return false;
  if(!tile.p.unlocked)return true;
  if(mode!=='cycle')return false;
  if(gardenCrops.some(([key])=>key===tile.p.key))return true;
  return gardenDrops.some(([key,name])=>key===tile.p.key&&g.Upgrades?.[name]&&
   !upgradeProtected(g,c,g.Upgrades[name])&&!C.has(g,name)&&!g.HasUnlocked?.(name));
 });
 return tile?{tile,m:info.m}:null;
}
function ascensionHarvestWait(g,c,now=Date.now(),saved=null){
 if(!modes(g,c).garden)return null;
 const info=C.garden(g);
 if(!info||info.m.freeze)return null;
 const step=info.m.nextStep,remaining=step-now;
 if(!saved&&(!Number.isFinite(remaining)||remaining<0||remaining>28000))return null;
 const tile=info.cells.find(tile=>{
  const {p,key,age,x,y}=tile;
  if(!p||!tile.unlocked||tile.mature||c.protectedTiles.includes(key))return false;
  if(saved)return saved.key===key&&saved.plant===p.key;
  const boost=C.num(info.m.plotBoost?.[y]?.[x]?.[0],1)*(1+.05*C.aura(g,'Supreme Intellect'));
  if(age+Math.floor(p.ageTick*boost)<p.mature||!p.immortal&&age+Math.ceil((p.ageTick+p.ageTickR)*boost)>=100)return false;
  if(!p.unlocked)return true;
  const crop=modes(g,c).garden==='cycle'&&gardenCrops.find(([name])=>name===p.key);
  return !!crop&&Math.min(g.cookies*crop[2],C.num(g.unbuffedCps,g.cookiesPs)*crop[1])>
   C.passiveIncome(g,true)*(remaining/1000+2)*2;
 });
 if(!tile)return null;
 const until=saved?.until??step+2000;
 if(now>=until)return null;
 return{key:tile.key,plant:tile.p.key,title:'等待 '+C.tileName(tile)+' '+tile.p.name+' 成熟',until};
}
function gardenSoil(g,c,info,key){
 const {m}=info,soil=m.soils?.[key];
 if(!c.gardenAutoSoil||!soil||m.soil===soil.id||m.nextSoil>Date.now()||
    (m.parent?.amount??g.Objects?.Farm?.amount??0)<soil.req||c.protectedTiles.length||
    c.holdCombo&&C.clickBuff(g))return null;
 return{kind:'soil',soil,seconds:0,reason:'切换土壤 · '+soil.name};
}
function gardenCycle(g,c,info){
 const {m,cells}=info;
 const relevant=cells.filter(tile=>tile.unlocked&&!c.protectedTiles.includes(tile.key));
 const pending=gardenDrops.filter(([key,name])=>m.plants[key]?.unlocked&&g.Upgrades?.[name]&&
  !upgradeProtected(g,c,g.Upgrades[name])&&!C.has(g,name)&&!g.HasUnlocked?.(name));
 const reward=rewardPurchase(g,c,gardenDrops.map(([,name])=>name),'购买花园奖励');
 if(reward?.kind&&!(c.holdCombo&&C.clickBuff(g))&&!['noUpgrade','both'].includes(c.challenge))return reward;
 const dirt=gardenSoil(g,c,info,'fertilizer');
 const keep=C.reserve(g,c),budget=Math.max(0,g.cookies-keep)*c.gardenSpend/100;
 const base=Math.max(0,C.num(g.unbuffedCps,g.cookiesPs));
 const growing=relevant.filter(tile=>tile.p);
 const outstanding=new Set(pending.map(([key])=>key));
 const hasDrop=growing.some(tile=>outstanding.has(tile.p.key));
 const ready=growing.find(tile=>tile.mature&&outstanding.has(tile.p.key));
 if(ready)return{kind:'harvest',tile:ready,seconds:0,reason:'收获以寻找花园掉落 · '+ready.p.name};
 const cashCrops=gardenCrops.filter(([key])=>c.gardenCrop==='auto'||key===c.gardenCrop);
 const eligible=cashCrops.map(([key,seconds,bank])=>{
  const plant=m.plants[key];
  if(!plant?.unlocked||!plant.plantable)return null;
  const cost=m.getCost(plant);
  const gain=Math.min(g.cookies*bank,base*Math.max(1,c.harvestBuff)*seconds);
  const growth=plant.mature/Math.max(.001,plant.ageTick+plant.ageTickR/2);
  return{plant,score:(gain-cost)/growth,cost};
 }).filter(Boolean).sort((a,b)=>b.score-a.score);
 let target=growing.find(tile=>outstanding.has(tile.p.key))?.p;
 if(!target&&pending.length)target=m.plants[pending[0][0]];
 const cashNames=new Set(cashCrops.map(([key])=>key));
 const nearWilt=({x,y,age,p})=>!p.immortal&&age+Math.ceil((p.ageTick+p.ageTickR)*
  C.num(m.plotBoost?.[y]?.[x]?.[0],1)*(1+.05*C.aura(g,'Supreme Intellect')))>=100;
 const payout=growing.find(tile=>tile.mature&&cashNames.has(tile.p.key)&&
  (C.cpsBuff(g)>=c.harvestBuff||nearWilt(tile)));
 if(payout)return{kind:'harvest',tile:payout,seconds:0,reason:'收获饼干 · '+payout.p.name};
 const planted=growing.find(tile=>cashNames.has(tile.p.key));
 const choice=eligible.find(row=>row.score>0&&row.cost<=budget);
 target??=planted?.p||choice?.plant;
 if(!target)return reward||{reason:'等待可按预算种植并回本的作物'};
 if(c.holdCombo&&(C.clickBuff(g)||C.cpsBuff(g)>1))return{reason:'等待临时增益结束后按基础价格种植'};
 if(dirt)return dirt;
 const crop=growing.filter(tile=>tile.p===target);
 const empty=relevant.find(tile=>!tile.p);
 const cost=m.getCost(target);
 if(empty&&Number.isFinite(cost)&&cost>=0&&cost*(crop.length+1)<=budget){
  return{kind:'plant',tile:{...empty,plant:target,cost},keep,cost,seconds:0,reason:'种植 '+target.name+(hasDrop||pending.length?' · 收集掉落':' · 收获饼干')};
 }
 if(crop.length){
  const next=Math.min(...crop.map(tile=>tile.mature?tile.death:tile.eta));
  return{kind:'wait',seconds:Math.max(info.next,next),reason:'等待 '+target.name+(crop.some(tile=>tile.mature)?' 的收获时机':' 成熟')};
 }
 return{reason:empty?'等待 '+target.name+' 种植预算':'等待空白地块'};
}
function gardenPlan(g,c,info=C.garden(g)){
 if(!info)return{reason:'农场升至 1 级解锁花园'};
 const {m,cells}=info;
 if(m.freeze)return{reason:'花园已冻结'};
 const cycle=modes(g,c).garden==='cycle';
 if(Object.values(m.plants).every(plant=>plant.unlocked))return cycle?gardenCycle(g,c,info):{reason:'种子已收齐'};
 const visible=cells.filter(tile=>tile.unlocked&&tile.p&&!c.protectedTiles.includes(tile.key));
 const spores=['brownMold','crumbspore'].filter(key=>m.plants[key]&&!m.plants[key].unlocked);
 const crop=visible.filter(tile=>!tile.p.unlocked||spores.length&&tile.p.key==='meddleweed')
  .sort((a,b)=>Number(b.mature)-Number(a.mature)||(a.mature?a.death-b.death:a.eta-b.eta))[0];
 if(crop)return crop.mature?{kind:'harvest',tile:crop,seconds:0,reason:'收获 '+C.tileName(crop)+' '+crop.p.name}:
  {kind:'wait',seconds:Math.max(info.next,crop.eta),reason:'等待 '+C.tileName(crop)+' '+crop.p.name+' 成熟'};
 const {empty,best}=breedLayout(info,c.protectedTiles);
 if(cycle){
  const key=best&&!best.missing.length&&best.eta<=info.next?'woodchips':'fertilizer';
  const soil=gardenSoil(g,c,info,key);
  if(soil)return soil;
 }
 const weed=m.plants.meddleweed;
 const wild=weed&&!weed.unlocked&&empty.some(tile=>!cells.some(neighbor=>neighbor.p&&neighbor.unlocked&&
  Math.abs(neighbor.x-tile.x)<=1&&Math.abs(neighbor.y-tile.y)<=1));
 const keep=C.reserve(g,c),budget=Math.max(0,g.cookies-keep)*c.gardenSpend/100;
 if(!best){
  if(wild)return{reason:'留空等待自然长出的杂草'};
  if(weed?.unlocked&&spores.length&&empty.length){
   const cost=m.getCost(weed);
   if(c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓种植'};
   if(cost<=budget)return{kind:'plant',tile:{...empty[0],plant:weed,cost},keep,seconds:0,reason:'种一株杂草以培育孢子'};
   return{reason:'等待杂草种植预算'};
  }
  return{reason:m.plantsUnlockedN>=m.plantsN?'种子已收齐':'等待可培育的种子、空格或解除保护'};
 }
 const name=m.plants[best.key].name;
 const tile=best.missing.find(parent=>parent.delay<=m.stepT);
 const target='培育 '+name+' · 留空 '+C.tileName(best.center);
 if(!tile){
  const delay=best.missing.length?Math.min(...best.missing.map(parent=>parent.delay)):0;
  return{kind:'wait',reason:target+(delay?' · 等待亲本播种时机':' · 等待亲本生长和突变'),seconds:delay||Math.max(info.next,best.eta)};
 }
 if(c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓种植'};
 if(best.cost>budget)return{reason:target+' · 等待 '+C.fmt(best.cost)+' 饼干种植预算'};
 return{kind:'plant',tile,keep,seconds:0,reason:target,cost:best.cost};
}

function officeTarget(g,c,m=C.mini(g,'Bank')){
 const object=g.Objects?.Cursor,office=m?.offices?.[m.officeLevel];
 if(!object||!Array.isArray(office?.cost)||m.officeLevel+1>=c.marketOfficeCap)return null;
 const [quantity,level]=office.cost;
 if(!Number.isInteger(quantity)||quantity<1||!Number.isInteger(level))return null;
 return{object,office,quantity,level,target:quantity+c.marketCursorKeep,label:'股市办公室'};
}
function marketDevelopment(g,c){
 if(modes(g,c).market!=='development')return{};
 if(['noUpgrade','both'].includes(c.challenge))return{reason:'无升级挑战保护：暂缓股市发展'};
 const m=C.mini(g,'Bank');
 if(!m)return{reason:'银行升至 1 级解锁股市'};
 if(c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓办公室和经纪人'};
 const office=officeTarget(g,c,m);
 let priority='';
 if(office){
  const {object,target,level,quantity}=office;
  if(object.level>=level&&object.amount>=target&&!c.blocked.includes('b:'+object.id)){
   return{kind:'office',m,quantity,reason:'升级股市办公室 · 消耗 '+quantity+' 个指针 · 保留 '+c.marketCursorKeep+' 个'};
  }
  priority=c.blocked.includes('b:'+object.id)?'指针受保护，暂缓升级办公室':
   '办公室需要 '+level+' 级指针、'+target+' 个指针';
 }
 const cap=Math.min(c.marketBrokerCap,m.getMaxBrokers?.()??0);
 if(m.brokers<cap){
  const cost=m.getBrokerPrice?.();
  const available=Math.max(0,g.cookies-C.reserve(g,c));
  if(Number.isFinite(cost)&&cost>=0&&cost<=available*c.marketBudget/100){
   return{kind:'broker',m,cost,reason:'雇佣经纪人 · '+m.brokers+' / '+cap};
  }
  return{reason:priority||'等待经纪人预算'};
 }
 return{reason:priority};
}
function finishAllowance(g,c,bank){
 const stocks=bank.goodsById.filter(good=>good.stock>0);
 const plots=modes(g,c).garden?C.garden(g)?.cells:[];
 const planted=plots?.filter(tile=>tile.unlocked&&tile.p&&!c.protectedTiles.includes(tile.key)).length??0;
 const marketWait=stocks.some(good=>good.last===1)?Math.min(65,C.num(bank.secondsPerTick,60)+2):0;
 return stocks.length+marketWait+planted+5+(planted?30:0);
}
function marketLoanPlan(g,c,job,clickRate){
 const activeModes=modes(g,c);
 if(activeModes.market!=='development'||!autoAscension(activeModes.ascension)||!activeModes.magic||
    !c.marketLoan||c.marketLoanSave!==g.fullDate||c.challenge!=='none'||!c.click||!c.ascendCombo||
    C.veil(g,c)||g.ascensionMode||g.nextAscensionMode||g.recalculateGains||
    job?.phase!=='prepare'||job.round!==[g.fullDate,g.startDate,g.seed].join(':')||
    !job.combo?.triggered||job.loanUsed)return null;
 if(c.protectShiny&&g.wrinklers?.some(w=>w.type===1&&w.phase>0))return null;
 const budget=heavenlyBudget(g,job.names,c),gained=C.prestige(g);
 if(budget.error||gained<Math.max(job.target,c.ascendTarget)||gained+C.num(g.heavenlyChips)<budget.cost)return null;
 const m=C.mini(g,'Bank'),id=c.marketLoan,book=C.mini(g,'Wizard tower');
 const loan=m?.loanTypes?.[id-1],minOffice=[2,4,5][id-1];
 if(!loan||m.officeLevel<minOffice||book?.spellsCastTotal!==job.combo.index+1||typeof m.takeLoan!=='function')return null;
 if(Object.values(g.buffs||{}).some(buff=>/^Loan [1-3](?: \(interest\))?$/.test(buff.name||'')))return null;
 const active=Object.values(g.buffs||{}).find(buff=>buff.name==='Click frenzy'&&buff.multClick>1);
 if(!active||C.cpsBuff(g)<7)return null;
 const fps=C.num(g.fps,30)||30;
 const frenzy=Object.values(g.buffs||{}).filter(buff=>buff.multCpS>1&&Number.isFinite(buff.time));
 const seconds=Math.min(active.time/fps,...frenzy.map(buff=>buff.time/fps));
 const [,multiplier,duration,,,fraction]=loan;
 const additional=C.num(g.cookiesPs)*(multiplier-1),cost=g.cookies*fraction;
 const wrapUp=activeModes.ascension==='settle'?finishAllowance(g,c,m):0;
 if(!Number.isFinite(cost)||cost<=0||g.cookies-cost<C.reserve(g,c,additional)||!Number.isFinite(seconds)||
    seconds<2||duration*60<seconds+job.prep.length+wrapUp+15||!(clickRate>0))return null;
 const passive=additional*(1-C.clamp(g.cpsSucked,0,1));
 const clicks=C.num(g.computedMouseCps)*C.productionClickShare(g)*(multiplier-1)*Math.min(c.rate,clickRate);
 const projected=(passive+clicks)*seconds;
 if(!Number.isFinite(projected)||projected<cost*1.5)return null;
 return{kind:'loan',m,id,cost,reason:'领取贷款 '+id+' · 叠加本次转生爆发'};
}
function finishMarket(g,c,ledger,legacyContext,skipped=[]){
 if(!modes(g,c).market)return null;
 const m=C.mini(g,'Bank'),round=[g.fullDate,g.startDate,g.seed].join(':');
 if(!m||typeof m.sellGood!=='function'||!(g.cookiesPsRawHighest>0))return null;
 const positions=m.goodsById.filter(good=>{
  const lot=ledger[good.id],price=m.getGoodPrice(good);
  return good.stock>0&&!skipped.includes(good.id)&&lot?.stock===good.stock&&Number.isFinite(lot.cost)&&
   (lot.round?lot.round===round:legacyContext===String(g.startDate))&&
   Number.isFinite(price)&&price>0;
 });
 const good=positions.find(good=>good.last!==1);
 if(good)return{m,good};
 if(positions.length&&Number.isFinite(m.tickT)&&m.secondsPerTick>0)return{waiting:true,m};
 return null;
}
function chocolateEggPlan(g,c){
 const upgrade=g.Upgrades?.['Chocolate egg'];
 if(!upgrade?.unlocked||upgrade.bought||C.has(g,upgrade.name)||upgradeProtected(g,c,upgrade)||
    typeof upgrade.buy!=='function'||!upgrade.canBuy?.())return null;
 const cost=upgrade.getPrice?.();
 if(!Number.isFinite(cost)||cost<0||cost>g.cookies-C.reserve(g,c))return null;
 const gain=(g.cookies-cost)*.05;
 if(!Number.isFinite(gain)||gain<=cost)return null;
 return{upgrade,gain,cost};
}
function marketOrder(g,c,hist,ledger){
 const data=C.market(g,hist);
 if(!data)return{reason:'银行升至 1 级解锁股市'};
 if(c.holdCombo&&C.clickBuff(g))return{reason:'爆发期间暂停交易'};
 const managed=!!modes(g,c).market;
 const liquid=Math.max(0,g.cookies-C.reserve(g,c));
 const basisFor=row=>ledger[row.q.id]?.stock===row.q.stock?ledger[row.q.id]:null;
 const invested=managed?data.goods.reduce((total,row)=>{
  const lot=basisFor(row);
  const cost=lot?C.num(lot.cookies,lot.cost*lot.stock*data.scale):0;
  return total+C.num(cost);
 },0):0;
 const budget=Math.max(0,Math.min(liquid,(liquid+invested)*c.marketBudget/100-invested));
 const orders=[];
 let samples=0;
 for(const row of data.goods){
  const q=row.q,t=c.marketThresholds[q.id],custom=t&&t.buy<t.sell;
  const sampled=row.samples>=c.marketMinSamples;
  if(sampled||custom)samples++;
  const low=custom?row.price<=t.buy:sampled&&row.percentile<=c.marketBuy;
  const high=custom?row.price>=t.sell:sampled&&row.percentile>=c.marketSell;
  const basis=basisFor(row)?.cost,units=q.stock;
  if(high&&units>0&&Number.isFinite(basis)&&row.price>=basis*(1+c.marketProfit/100)&&q.last!==1){
   orders.push({side:'sell',row,units,basis});
  }
  const quantity=Math.min(c.marketCap,row.capacity,Math.floor(budget/(row.buyCost||Infinity)));
  if(low&&units===0&&q.last!==2&&quantity>0)orders.push({side:'buy',row,units:quantity});
 }
 if(managed)orders.sort((a,b)=>Number(b.side==='sell')-Number(a.side==='sell')||
  (a.side===b.side&&a.side==='buy'?a.row.percentile-b.row.percentile:0));
 return{data,orders,budget,reason:orders.length?'':!samples?
  '等待每种商品积累 '+c.marketMinSamples+' 个报价样本':'等待报价、仓位和预算同时满足'};
}

function wrinklerPlan(g,c,managed=''){
 const live=(g.wrinklers||[]).filter(w=>w.phase===2&&w.hp>0);
 const limit=g.getWrinklersMax?.()??10;
 const keep=managed==='drops'?0:managed==='yield'?Math.max(0,limit-1):c.wrinklerKeep;
 if(live.length<=keep)return{reason:'保留 '+keep+' 只，目前 '+live.length+' 只'};
 const target=live.filter(w=>!(managed||c.protectShiny)||w.type!==1).sort((a,b)=>b.sucked-a.sucked)[0];
 if(!target)return{reason:'闪光皱纹虫受保护'};
 const value=C.wrinklerValue(g,target);
 if(managed==='yield'&&value<Math.max(1,C.num(g.unbuffedCps,g.cookiesPs))*1800){
  return{reason:'等待单只储量达到 30 分钟基础产量'};
 }
 if(managed==='drops'&&target.sucked<=0)return{reason:'等待普通皱纹虫开始储存饼干'};
 return{target,value};
}
const dragonRewards=['Dragon scale','Dragon claw','Dragon fang','Dragon teddy bear'];
function dragonCap(g,c,mode){
 const collectCap=C.has(g,'Pet the dragon')?8:5;
 return Math.min(c.dragonMax,g.dragonLevels.length-1,mode==='hatch'?5:mode==='collect'?collectCap:Infinity);
}
function dragonTrainingTarget(g,c,mode){
 const level=g.dragonLevel,levels=g.dragonLevels;
 if(!levels||level<5||level>=dragonCap(g,c,mode))return null;
 const stock=mode==='collect'?101:100;
 if(level<levels.length-3){
  const object=g.ObjectsById?.[level-5];
  return object?{object,target:stock,label:'养龙训练'}:null;
 }
 const target=level===levels.length-3?50:200;
 const object=g.ObjectsById?.find(item=>item.amount<target&&!item.locked&&!c.blocked.includes('b:'+item.id));
 return object?{object,target,label:'养龙训练'}:null;
}
function dragonPlan(g,c,mode){
 if(!C.has(g,'A crumbly egg')){
  return mode?collectUpgrade(g,c,'A crumbly egg','购买龙蛋','等待龙蛋解锁'):{reason:'等待获得龙蛋'};
 }
 const reward=mode?rewardPurchase(g,c,dragonRewards,'购买龙掉落',['Dragon teddy bear','Dragon claw','Dragon scale','Dragon fang']):null;
 if(reward?.kind&&!(c.holdCombo&&C.clickBuff(g)))return reward;
 const current=g.dragonLevel,cap=dragonCap(g,c,mode);
 if(current>=cap)return reward||{reason:mode==='collect'&&!C.has(g,'Pet the dragon')?
  '已孵化 · 等待天堂升级「抚摸龙」':'已达到训练目标 '+cap+' 级'};
 if(mode&&c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓养龙'};
 const material=mode&&dragonTrainingTarget(g,c,mode);
 if(mode==='collect'&&material&&material.object.amount<material.target){
  return{reason:'训练需要 '+material.target+' 个'+(material.object.dname||material.object.name)+'，保留 1 个'};
 }
 const step=g.dragonLevels[current],cost=current<5?1000000*2**current:0;
 if(cost&&g.cookies-cost<C.reserve(g,c))return{reason:'训练受到饼干保留线限制'};
 if(!step?.cost?.())return{reason:'等待材料 · '+C.plain(step?.costStr?.())};
 return{kind:'train',current,cap,step,reason:'训练至 '+(current+1)+' 级 · '+C.plain(step.costStr?.())};
}
function dragonDrops(g){
 return missingDrops(g,dragonRewards);
}
function dragonRewardStatus(g){
 const unlocked=dragonRewards.filter(name=>!C.has(g,name)&&g.HasUnlocked?.(name)).length;
 const missing=dragonDrops(g).length;
 return {missing,unlocked,bought:dragonRewards.length-missing-unlocked};
}
function growthAura(g,c){
 if(g.dragonAura||g.dragonLevel<Math.min(c.dragonMax,g.dragonLevels.length-1))return null;
 const name=g.dragonLevel>=19?'Radiant Appetite':c.click?'Dragon Cursor':'Breath of Milk';
 const aura=Object.values(g.dragonAuras||{}).find(item=>item.name===name);
 const id=aura?.id??Number(Object.keys(g.dragonAuras||{}).find(key=>g.dragonAuras[key]===aura));
 const highest=[...(g.ObjectsById||[])].reverse().find(object=>object.amount>0);
 return Number.isInteger(id)&&id>0&&g.dragonLevel>=id+4&&g.dragonAura2!==id&&highest?.amount>1?{id,aura,highest}:null;
}

function missingDrops(g,drops){
 return (drops||[]).filter(name=>!C.has(g,name)&&!g.HasUnlocked?.(name));
}
function upgradeProtected(g,c,upgrade){
 return upgrade.isVaulted?.()||g.vault?.includes(upgrade.id)||c.blocked.includes('u:'+upgrade.id);
}
function collectUpgrade(g,c,name,action,waiting){
 const upgrade=g.Upgrades?.[name];
 if(!upgrade?.unlocked)return{reason:waiting};
 if(upgradeProtected(g,c,upgrade))return{reason:'升级受保护 · '+(upgrade.dname||name)};
 const cost=upgrade.getPrice();
 if(!Number.isFinite(cost)||cost<0)return{reason:'无法核对 '+(upgrade.dname||name)+' 的价格'};
 const quote={key:name,title:action+' · '+(upgrade.dname||name),cost};
 if(cost>g.cookies-C.reserve(g,c))return{quote,reason:'等待购买预算 · '+(upgrade.dname||name)};
 return{kind:'buy',upgrade,cost,reason:action+' · '+(upgrade.dname||name)};
}
const prioritySeasonRewards=["Santa's bottomless bag",'Reindeer baking grounds','Omelette','Season savings','Toy workshop'];
function seasonRewards(g){
 const dominion="Santa's dominion";
 return {
  christmas:[...(g.santaDrops||[]),...(g.reindeerDrops||[]),...(g.Upgrades?.[dominion]?[dominion]:[])],
  easter:g.easterEggs||[],
  halloween:g.halloweenDrops||[],
  valentines:g.heartDrops||[]
 };
}
function rewardPurchase(g,c,names,label,priorities=[]){
 const choices=[];
 let protectedName='',special;
 for(const name of new Set(names)){
  const upgrade=g.Upgrades?.[name];
  if(!upgrade?.unlocked||upgrade.bought||C.has(g,name))continue;
  if(upgradeProtected(g,c,upgrade)){
   protectedName||=upgrade.dname||name;
   continue;
  }
  if(C.upgradeClass(g,upgrade)==='特殊操作'){
   special||=upgrade;
   continue;
  }
  const cost=upgrade.getPrice?.();
  if(!Number.isFinite(cost)||cost<0)continue;
  const index=priorities.indexOf(name);
  choices.push({upgrade,cost,priority:index<0?priorities.length:index});
 }
 choices.sort((a,b)=>a.priority-b.priority||a.cost-b.cost);
 const budget=g.cookies-C.reserve(g,c);
 const next=choices.find(choice=>choice.cost<=budget);
 if(next){
  const {upgrade,cost}=next;
  const action=typeof label==='function'?label(upgrade):label;
  return{kind:'buy',upgrade,cost,reason:action+' · '+(upgrade.dname||upgrade.name)};
 }
 const waiting=choices[0];
 if(waiting){
  const {upgrade,cost}=waiting;
  const action=typeof label==='function'?label(upgrade):label;
  return{quote:{key:upgrade.name,title:action+' · '+(upgrade.dname||upgrade.name),cost},
   reason:'等待购买预算 · '+(upgrade.dname||upgrade.name)};
 }
 if(protectedName)return{reason:'奖励受保护 · '+protectedName};
 if(special)return{manual:special,reason:'可手动购买的奖励 · '+(special.dname||special.name)};
 return null;
}
function seasonPlan(g,c){
 if(['noUpgrade','both'].includes(c.challenge))return{reason:'无升级挑战保护'};
 if(c.holdCombo&&C.clickBuff(g))return{reason:'点击爆发期间暂缓季节采购和切换'};
 const lists=seasonRewards(g),rewards=rewardPurchase(g,c,Object.values(lists).flat(),upgrade=>
  g.heartDrops?.includes(upgrade.name)?'购买情人节饼干':'购买季节奖励',prioritySeasonRewards);
 if(rewards?.kind)return rewards;
 if(rewards?.manual?.name==='Chocolate egg'&&modes(g,c).ascension==='settle'){
  rewards.reason='巧克力蛋已解锁 · 留到转生前结算';
 }
 const groups=[
  {key:'christmas',missing:missingDrops(g,lists.christmas)},
  {key:'easter',missing:missingDrops(g,lists.easter)},
  {key:'halloween',missing:missingDrops(g,lists.halloween)},
  {key:'valentines',missing:lists.valentines.filter(name=>!C.has(g,name))}
 ];
 const canWrinkle=!!g.elderWrath||g.wrinklers?.some(w=>w.phase>0);
 const current=groups.find(group=>group.key===g.season&&group.missing.length);
 if(current&&(current.key!=='halloween'||canWrinkle)){
  if(current.key==='valentines'){
   const name=current.missing[0];
   return rewards||{reason:'等待达到情人节饼干解锁条件 · '+(g.Upgrades?.[name]?.dname||name)};
  }
  if(g.season==='christmas'&&current.missing.some(name=>name==="Santa's dominion"||g.santaDrops?.includes(name))){
   const next=C.num(g.santaLevel)+1;
   if(!C.has(g,'A festive hat'))return collectUpgrade(g,c,'A festive hat','购买节日帽以培养圣诞老人','等待圣诞节解锁节日帽');
   if(next<=14){
    const cost=next**next;
    return g.cookies>cost&&g.cookies-cost>=C.reserve(g,c)?{kind:'santa',next,cost,reason:'培养圣诞老人以解锁节日礼物'}:
     {quote:{key:'santa-'+next,title:'培养圣诞老人',cost},reason:'等待圣诞老人培养预算'};
   }
  }
  return{reason:'继续收集 '+(g.seasons?.[current.key]?.name||current.key)+' · 缺 '+current.missing.length+' 件掉落'};
 }
 const available=groups.filter(group=>group.missing.length&&g.seasons?.[group.key]);
 if(!available.length)return rewards||{reason:'已收集支持的季节掉落'};
 const candidates=available.filter(group=>group.key!=='halloween'||canWrinkle);
 if(!candidates.length)return{reason:C.has(g,'Elder Covenant')?'万圣节掉落需要皱纹虫 · 当前长者盟约阻止其出现':
  '万圣节掉落需要皱纹虫 · 授权研究至「一心」或手动开启老太婆末日'};
 if(C.num(g.seasonUses)>=c.managed.seasonLimit)return{reason:'本轮季节切换已达 '+c.managed.seasonLimit+' 次上限'};
 for(const group of candidates){
  const season=g.seasons[group.key],upgrade=g.Upgrades?.[season.trigger];
  if(!upgrade?.unlocked||upgradeProtected(g,c,upgrade))continue;
  const cost=upgrade.getPrice();
  if(!Number.isFinite(cost)||cost<0)continue;
  if(cost>g.cookies-C.reserve(g,c))return{quote:{key:group.key,title:'切换至 '+season.name,cost},reason:'等待 '+season.name+' 切换预算'};
  return{kind:'switch',key:group.key,upgrade,cost,reason:'切换至 '+season.name+' · 缺 '+group.missing.length+' 件掉落'};
 }
 return{reason:'等待季节切换器解锁'};
}

const economyRules=new Set(['purchase','research','season','plant','trade','dragon','aura']);
function coordinated(g,c){
 return modes(g,c).ascension==='settle';
}
function marketAction(g,c,hist,ledger,loan){
 if(loan)return{kind:'development',move:loan,id:'loan-'+loan.id,title:loan.reason,cost:loan.cost};
 const {data,orders}=marketOrder(g,c,hist,ledger);
 const exit=orders?.find(order=>order.side==='sell');
 const development=marketDevelopment(g,c);
 if(!exit&&development.kind)return{kind:'development',move:development,id:development.kind,
  title:development.reason,cost:development.cost??0,usesBuildings:development.kind==='office'};
 const order=exit||orders?.[0];
 if(!order)return null;
 const {side,row,units}=order;
 return{kind:'order',market:data.m,order,id:side+'-'+row.q.id,title:(side==='sell'?'卖出 ':'买入 ')+row.q.name+' ×'+units,
  cost:side==='buy'?row.buyCost*units:0,income:side==='sell'};
}
function economyPlan(g,c,{purchase,hist={},ledger={},loan,settling=false,unavailable=()=>false,
 consecutive=0,lastWorked={}}={}){
 const m=modes(g,c),proposals=[];
 function add(rule,quote,ready,weight=0,extra={}){
  if(!quote||!Number.isFinite(quote.cost)||quote.cost<0)return null;
  const row={...quote,id:rule+':'+quote.key,rule,ready,weight,delta:0,...extra};
  row.seconds=C.purchaseDelay(g,c,{price:row.cost,delta:row.delta},null,true);
  if(rule!=='purchase'&&row.cost>0&&row.cost>g.cookies-C.reserve(g,c,row.delta))row.ready=false;
  if(!settling&&c.holdCombo&&C.clickBuff(g)&&(row.cost>0||row.usesBuildings))row.ready=false;
  if(unavailable(row.id))row.ready=false;
  proposals.push(row);
  return row;
 }
 if(c.trade&&settling){
  const trade=loan&&marketAction(g,c,hist,ledger,loan);
  const action=trade&&add('trade',{key:trade.id,title:trade.title,cost:trade.cost},true,0,{payload:trade});
  return{action:action?.ready?action:undefined,alternatives:[],held:0};
 }
 if(settling)return{alternatives:[],held:0};
 const blocksUpgrades=['noUpgrade','both'].includes(c.challenge);
 const target=purchase?.funding||purchase?.target;
 const prioritized=c.purchase&&target&&C.canAutoPurchase(c,target);
 const manual=prioritized&&c.purchaseMode!=='efficient';
 const storeNext=purchase?.next;
 const store=prioritized&&add('purchase',{key:target.id,title:'买入 '+target.name,cost:target.price},
  !!storeNext&&(storeNext.id===target.id||purchase.bridge||purchase.funding),purchase.unlock?6:1,
  {payload:purchase,delta:target.delta,manual,unlock:purchase.unlock,waiting:purchase.reason||purchase.detail});
 // The store may propose a small purchase first while keeping its larger goal funded.
 const storeStep=store&&storeNext?{...store,id:'purchase:'+storeNext.id, title:'买入 '+storeNext.name,
  cost:storeNext.price,delta:storeNext.delta,detail:purchase.detail,seconds:0}:null;
 if(storeStep&&unavailable(storeStep.id))store.ready=false;

 if(m.research){
  const plan=researchPlan(g,c);
  const quote=plan.quote;
  const delta=plan.upgrade?C.estimate(g,{upgrade:plan.upgrade}).delta:0;
  add('research',quote,!!plan.upgrade,plan.upgrade?.name==='One mind'||quote?.key==='One mind'?7:4,{delta,waiting:plan.reason});
 }
 if(c.season&&!blocksUpgrades){
  const key=c.seasonTarget,season=g.seasons?.[key],upgrade=g.Upgrades?.[season?.trigger];
  const manualSeason=!m.season&&key!==g.season&&upgrade?.unlocked&&!upgradeProtected(g,c,upgrade);
  const plan=m.season?seasonPlan(g,c):manualSeason?{kind:'switch',key,upgrade,cost:upgrade.getPrice(),
   reason:'切换至 '+season.name}:null;
  const quote=plan?.kind?{key:plan.key||plan.upgrade?.name||'santa-'+plan.next,title:plan.reason,cost:plan.cost}:plan?.quote;
  const delta=plan?.kind==='buy'?C.estimate(g,{upgrade:plan.upgrade}).delta:0;
  add('season',quote,!!plan?.kind&&plan.cost<=g.cookies-C.reserve(g,c),plan?.kind==='switch'?5:3,{delta,waiting:plan?.reason});
 }
 if(c.plant){
  if(m.garden){
   const plan=gardenPlan(g,c),kind=plan.kind;
   if(['buy','soil','harvest','plant'].includes(kind)){
    add('plant',{key:plan.tile?.key||plan.upgrade?.name||kind,title:plan.reason,cost:plan.tile?.cost??plan.cost??0},
     true,0,{income:kind==='harvest',delta:kind==='buy'?C.estimate(g,{upgrade:plan.upgrade}).delta:0});
   }
  }else{
   const {tiles,budget,keep,reason}=C.plantingPlan(g,c),tile=tiles[0];
   if(!reason&&tile&&tile.cost<=budget&&tile.cost<=g.cookies-keep){
    add('plant',{key:tile.key,title:'在 '+C.tileName(tile)+' 补种 '+tile.plant.name,cost:tile.cost},true);
   }
  }
 }
 if(c.trade){
  const trade=marketAction(g,c,hist,ledger);
  if(trade)add('trade',{key:trade.id,title:trade.title,cost:trade.cost},true,0,
   {payload:trade,income:trade.income,usesBuildings:trade.usesBuildings});
 }
 if(c.dragon&&!blocksUpgrades){
  const plan=dragonPlan(g,c,m.dragon);
  const quote=plan.kind?{key:plan.upgrade?.name||'train-'+plan.current,title:plan.reason,
   cost:plan.cost??(plan.current<5?1000000*2**plan.current:0)}:plan.quote;
  add('dragon',quote,!!plan.kind,plan.kind==='train'&&plan.current>=5?0:3,
   {usesBuildings:plan.kind==='train'&&plan.current>=5,waiting:plan.reason});
 }
 if(c.aura){
  const automatic=m.dragon&&c.aura0<0&&c.aura1<0;
  const growth=automatic?growthAura(g,c):null;
  const slot=!automatic?[0,1].find(slot=>c['aura'+slot]>=0&&c['aura'+slot]!==g[slot?'dragonAura2':'dragonAura']):undefined;
  const target=growth?.id??c['aura'+slot];
  const aura=g.dragonAuras?.[target];
  if(aura&&g.dragonLevel>=target+4&&(slot!==1||g.dragonLevel>=g.dragonLevels.length-1)){
   add('aura',{key:(growth?'growth':slot)+'-'+target,title:'配置龙光环 · '+(aura.dname||aura.name),cost:0},
    true,0,{usesBuildings:true});
  }
 }
 const income=C.passiveIncome(g,true);
 const surplus=Math.max(0,g.cookies-C.reserve(g,c));
 const priority=proposals.filter(row=>row!==store&&row.weight&&row.seconds<=120&&
   (row.cost<=120*income||row.cost<=surplus*.25))
  .sort((a,b)=>(a.seconds+(income>0?a.cost/income:0))/a.weight-
   (b.seconds+(income>0?b.cost/income:0))/b.weight);
 const goal=(store&&(manual||purchase.unlock)?store:null)||priority[0]||
  (store?.seconds<=120?store:null);
 const ready=proposals.filter(row=>row.ready);
 const fits=row=>!goal||(!(row.usesBuildings&&(goal.manual||goal.unlock||goal.seconds>0))&&
  row.cost<=g.cookies-C.reserve(g,c,row.delta+goal.delta)-goal.cost);
 const primary=goal?.ready?(goal===store?storeStep:goal):undefined;
 const extra=ready.filter(row=>row!==goal&&row!==store&&!row.income&&
  (row.cost===0&&!row.usesBuildings||fits(row)));
 if(store?.ready&&store!==goal&&fits(storeStep))extra.push(storeStep);
 extra.sort((a,b)=>(lastWorked[a.rule]||0)-(lastWorked[b.rule]||0));
 const release=ready.find(row=>row.income);
 const action=(goal?.manual?primary:null)||release||
  (consecutive>=3&&!goal?.manual?extra[0]:null)||primary||extra[0];
 const alternatives=ready.filter(row=>row!==goal&&row.rule!==action?.rule).map(row=>({...row,
  waiting:fits(row)?'候选 · 等待调度':'等待当前目标的预算'}));
 return{action,goal,alternatives,primary:!!action&&action===primary,
  held:goal?Math.min(goal.cost,Math.max(0,g.cookies-C.reserve(g,c,goal.delta))):0};
}

return{configured,modes,autoAscension,pending,active,owner,moduleForRule,execution,pantheonLineup,purchasePlan,keepingDropBonus,spellPlan,gardenPlan,
 marketOrder,marketDevelopment,marketLoanPlan,wrinklerMode,wrinklerPlan,dragonPlan,dragonDrops,dragonRewardStatus,
 growthAura,seasonRewards,seasonPlan,halloweenResearchNeeded,
 heavenlyBudget,ascensionPlan,ascensionCombo,ascensionPrep,ascensionPrepCost,permanentSlots,researchPlan,
 finishGarden,ascensionHarvestWait,finishMarket,chocolateEggPlan,economyRules,coordinated,economyPlan};
});
