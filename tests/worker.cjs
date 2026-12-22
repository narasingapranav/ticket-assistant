const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const alarms = new Map();
const messages = [];
const event = {addListener(){}};
let handler;
const data = {reminders:true,manual:{0:Date.now()+3600000}};
const chrome = {
 storage:{local:{get:async()=>data},onChanged:event},
 runtime:{onInstalled:event,onStartup:event,onMessage:event,onUpdateAvailable:event},
 tabs:{onRemoved:event,onUpdated:event},
 alarms:{getAll:async()=>[...alarms.values()],create:async(name,v)=>alarms.set(name,{name,scheduledTime:v.when}),
   clear:async name=>alarms.delete(name), onAlarm:{addListener(fn){handler=fn}}},
 notifications:{create:async v=>messages.push(v)}
};
const context=vm.createContext({Date:class extends Date {static now(){return Date.parse("2027-01-01T00:00:00Z")}},chrome,console,importScripts(){}});
for(const file of ['services.js','worker.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
(async()=>{
 await context.schedule();
 assert([...alarms.keys()].some(name=>name.startsWith('ttd:refresh:')));
 assert(![...alarms.keys()].some(name=>name.startsWith('ttd:20:')));
 const group=[...alarms.values()].filter(a=>a.name.startsWith('ttd:0:'));
 assert.deepEqual(group.map(a=>(Date.parse("2027-01-19T04:30Z")-a.scheduledTime)/60000),[30,15,5]);
 await context.schedule();
 await handler({...group[0],scheduledTime:context.Date.now()});
 assert.equal(messages.length,1);
 data.reminders=false;
 await context.schedule();
 assert.equal(alarms.size,0);
 await handler(group[1]);
 assert.equal(messages.length,1);
 console.log('PASS reminder offsets, dispatch, cancellation and disabled protection');
})();
