const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const nodes={},alerts=[],fills=[];
const element=id=>nodes[id]??={value:'',replaceChildren(){},add(){},disabled:false};
const event={addListener(){}};
const profiles=['One','Two'].map((name,i)=>({id:String(i),name,age:'32',gender:'Female',mobile:'0000000000',idType:'Aadhaar',idNumber:["200000000009","200000000013","200000000021","200000000032"][i]}));
let state={visible:true,path:'/home/dashboard',login:'Check sign-in on TTD',count:0};
let onUpdate,onCard;
const chrome={runtime:{id:'ta',onMessage:{addListener(fn){onCard=fn;}}},
 storage:{onChanged:event,local:{get:async()=>({families:[{id:'family',gothram:'Example',contact:{mobile:'8000000000',city:'Test City'},ids:['1','0']}],selectedProfileIds:['0','1']})}},
 windows:{create:async()=>({tabs:[{id:12}]}),update:async()=>{}},
 notifications:{create:async n=>alerts.push(n.message)},
 tabs:{onUpdated:{addListener(fn){onUpdate=fn;}},onRemoved:event,get:async()=>({url:'https://ttdevasthanams.ap.gov.in'+state.path}),update:async()=>({windowId:4}),
  sendMessage:async(id,m)=>{
    assert.equal(id,12);
    if(m.action==='bookingState')return state;
    if(m.action==='bookingOpen')return {opened:true};
    if(m.action==='fillForm'){fills.push(m);return {success:true,stats:{filled:10,missingCount:0}};}
  }}
};
const ctx=vm.createContext({chrome,URL,console,setInterval(){},Option:class{},document:{getElementById:element},
 ProfileStorage:{loadSelection:vm.runInNewContext(read('storage/profiles.js')+';ProfileStorage.loadSelection',{chrome}),getProfiles:async()=>profiles,locked:false,lock(){}}});
const run=s=>vm.runInContext(s,ctx);
for(const file of ['services.js','storage/aadhaar.js','booking-mode.js','popup/booking.js'])run(read(file));
const logic=run('BookingMode');
assert(logic.matchesService(3,'/apd/slot-booking',''));
assert(!logic.matchesService(3,'/apd/slot-booking','Angapradakshinam (for Locals)'));
assert(!logic.matchesService(5,'/usses/welcome',''));
assert(logic.matchesService(1,'/arjitha-seva/pilgrim-details',''));
assert.equal(logic.login('Log in\nGet OTP'),'Sign in required');
assert.equal(logic.login('My Profile'),'Signed-in controls visible');
assert.equal(logic.clock(609),'00:10:09');
assert.equal(logic.clock(null),'Waiting');
assert.equal(logic.issues(profiles).length,0);
assert(logic.advice(profiles).includes('Gothram'));
assert(!logic.advice([{gothram:'Example'}]));
const problems=logic.issues([{...profiles[0],age:'',gender:'',mobile:'12',idNumber:'200000000000',email:'bad',pincode:'0'}]).join(' ');
for(const issue of ['age','gender','mobile','Aadhaar checksum','email','PIN'])assert(problems.includes(issue));
assert(logic.issues([...profiles,profiles[0]]).length);
assert.deepEqual([60,30,10,5].map(n=>logic.threshold(n+2,n)),[60,30,10,5]);
assert.equal(logic.threshold(5,4),undefined);
const settle=()=>new Promise(done=>setImmediate(done));
(async()=>{
 await settle();
 for(const allow of [false,true]){
   state={visible:true,path:'/home/dashboard',login:'Check sign-in on TTD',count:0};
   element('family').value='family';await element('family').onchange();
   assert(run("selection.every(p=>p.gothram==='Example'&&p.mobile==='8000000000'&&p.city==='Test City')"));
   element('auto').checked=allow;
   await element('start').onclick();await settle();
   await element('open').onclick();
   const tick=()=>run('sample(session)');
   const before=alerts.length;
   state={...state,path:'/curtain'};await tick();
   assert(element('open').disabled&&element('status').textContent.includes('holding page'));
   state={...state,path:'/home/dashboard',cardReady:false};await tick();
   assert(element('open').disabled);
   state.cardReady=true;
   const card={action:'bookingCardVisible',index:5};
   onCard(card,{id:'ta',tab:{id:13},frameId:0});await settle();
   assert(element('open').disabled);
   onCard(card,{id:'ta',tab:{id:12},frameId:0});await settle();
   assert(!element('open').disabled);
   onUpdate(12,{status:'complete'});await settle();
   await tick();
   assert.equal(alerts.length,before+1);
   assert(!element('open').disabled);
   await element('open').onclick();
   state={...state,path:'/special-entry/slots',queued:true,seconds:62,matches:true};await tick();run('paintClock()');
   state.seconds=59;await tick();run('paintClock()');
   assert(alerts.some(m=>m.includes('59 seconds')));
   state={...state,queued:false,ready:true};await tick();
   assert(alerts.some(m=>m.includes('queue has ended')));
   state={...state,path:'/special-entry/pilgrim-details',count:1,details:true,blank:true};
   await tick();await tick();assert.equal(fills.length,0);
   state.count=2;state.blank=false;await tick();await tick();assert.equal(fills.length,0);
   state.blank=true;state.visible=false;await tick();await tick();assert.equal(fills.length,0);
   state.visible=true;state.matches=false;await tick();await tick();assert.equal(fills.length,0);
   state.matches=true;await tick();await tick();await settle();
   assert.equal(fills.length,Number(allow));
   if(!allow){element('stop').onclick();await settle();}
 }
 assert.equal(fills[0].profiles[0].name,'Two');
 assert.equal(run('session'),null);
 console.log('PASS booking session, countdown, queue admission, family order, opt-in, matching blank rows and stop');
})();