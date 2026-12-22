'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const event={addListener(){}};
const db={familyInvites:['waiting','ready','expired'].map(token=>({token,reader:'private',expires:Date.now()+(token==='expired'?-1:60000)}))};
let scheduled=false,requests=0,notifications=0;
const chrome={
  runtime:{onStartup:event,onInstalled:event},
  storage:{local:{get:async()=>structuredClone(db),set:async values=>Object.assign(db,values)},onChanged:event},
  alarms:{get:async()=>scheduled,create:async()=>scheduled=true,clear:async()=>scheduled=false,onAlarm:event}
};
const notify=async()=>notifications++;
const fetch=async(url,opts)=>{
  const {token}=JSON.parse(opts.body);
  requests++;
  return new Response(token==='ready'?'x'.repeat(512):'');
};
const {pollReplies,syncReplyAlarm}=eval(fs.readFileSync('reply-worker.js','utf8')+'\n({pollReplies,syncReplyAlarm})');
(async()=>{
  await syncReplyAlarm();
  assert(scheduled);
  await pollReplies();
  await pollReplies();
  assert.deepEqual(db.replyReady,['ready']);
  assert.equal(notifications,1);
  assert.equal(requests,3);
  db.replyAlerts=false;
  await pollReplies();
  assert.equal(requests,3);
  assert(!scheduled);
  console.log('PASS parallel reply checks, expiry, deduplication and opt-out');
})();
