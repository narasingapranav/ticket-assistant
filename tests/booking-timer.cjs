const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const messages = [], notifications = [], badges = [];
let tick, receive, enabled = false;
const root = {innerText:'',get textContent(){return this.innerText;}};
const location = {pathname:'/arjitha-seva/slot-booking'};
const sender = {id:'test',frameId:0,tab:{id:7},url:'https://ttdevasthanams.ap.gov.in/home/dashboard'};
const chrome = {
  runtime:{id:'test',onMessage:{addListener(fn){receive=fn;}},sendMessage:async m=>{
    messages.push(m);
    receive(m,sender);
  }},
  action:{setBadgeText:async ({tabId,text})=>{assert.equal(tabId,7);badges.push(text);}},
  storage:{local:{get:async()=>({queueAlerts:enabled})}}
};
const ctx = vm.createContext({chrome,document:{querySelector:()=>root},location,
  setInterval(fn){tick=fn;},notify:async (_,msg)=>notifications.push(msg)});
for (const file of ['timer-worker.js','content/booking-timer.js'])
  vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
function show(text) { root.innerText=text;tick(); }
function queue(t) {show(t+"\nYou've been placed in a virtual queue due to exceptionally high demand");}
const flush = ()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  show('10:01\nDarshan Slots');
  assert.equal(messages.length,0);
  queue('10:00');
  assert.equal(badges.at(-1),'10m');
  queue('00:29');
  await flush();
  assert.equal(notifications.length,0);
  enabled=true;
  show('Seva Slots');
  await flush();
  assert.equal(notifications.length,1);
  assert.equal(badges.at(-1),'');
  queue('00:67');
  assert.equal(badges.at(-1),'Q');
  queue('02:41');
  assert.equal(vm.runInContext('queueStatus().seconds',ctx),161);
  queue('00:31');
  queue('00:30');
  queue('00:30');
  queue('00:09');
  queue('00:12');
  queue('00:10');
  queue('00:05');
  queue('00:00');
  show('Loading');
  await flush();
  assert.equal(notifications.length,4);
  show('Darshan Slots');
  show('Darshan Slots');
  await flush();
  assert.equal(notifications.length,5);
  assert.deepEqual(messages.slice(3).map(m=>m.alert).filter(Boolean),[30,10,5,'ready']);
  queue('01:00');
  location.pathname='/home/dashboard';
  show('Pilgrim Details');
  receive({action:'bookingTimer',queued:true,seconds:5,alert:5},{...sender,frameId:1});
  receive({action:'bookingTimer',queued:true,seconds:5,alert:5},{...sender,url:'https://example.com/'});
  await flush();
  assert.equal(notifications.length,5);
  assert.equal(badges.at(-1),'');
  console.log('PASS queue parsing, badge, opt-in, threshold crossings, admission, route exit and sender guards');
})();
