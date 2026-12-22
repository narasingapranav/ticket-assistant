const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const url = 'https://ttdevasthanams.ap.gov.in/sapthagiri/pilgrim-details';
const sender = {id:'local',frameId:0,documentId:'doc',tab:{id:1},url};
let attached=false, count=0, calls=0, active=true, fail=false, missing=false;
const chrome = {
  runtime:{id:'local',onMessage:{addListener(){}}},
  tabs:{
    get:async()=>({url,active}),
    sendMessage:async(id,message,target)=>{
      assert.equal(id,1);
      assert.equal(target.documentId,'doc');
      return missing && message.step==='option' ? null : {x:20,y:50};
    }
  },
  debugger:{
    attach:async()=>{attached=true; count++;},
    detach:async()=>{attached=false;},
    sendCommand:async(target,method,args)=>{
      assert.equal(method,'Input.dispatchMouseEvent');
      assert.equal(target.tabId,1);
      assert.equal(args.button,'left');
      assert(attached);
      calls++;
      if(fail) throw Error('test failure');
    }
  }
};
const context=vm.createContext({chrome});
vm.runInContext(fs.readFileSync('dropdown-worker.js','utf8'),context);
const select=(key,source=sender)=>context.selectOnTab({key,token:'test',url},source);
(async()=>{
  assert.equal(await select('gender'),true);
  assert.equal(calls,4);
  assert.equal(attached,false);
  assert.equal(await select('payment'),false);
  assert.equal(await select('gender',{...sender,frameId:1}),false);
  assert.equal(await select('state',{...sender,url:'https://example.com/'}),false);
  active=false;
  assert.equal(await select('state'),false);
  assert.equal(count,1);
  active=true;
  assert.equal(await select('gender',{...sender,url:'https://ttdevasthanams.ap.gov.in/home/dashboard'}),true);
  assert.equal(await context.selectOnTab({key:'gender',url:url+'?changed'},sender),false);
  assert.equal(await context.selectOnTab({key:'gender',url:'https://example.com/'},sender),false);
  assert.equal(count,2);
  missing=true;
  assert.equal(await select('language'),false);
  assert.equal(attached,false);
  missing=false;
  fail=true;
  await assert.rejects(select('gender'),/test failure/);
  assert.equal(attached,false);
  console.log('PASS dropdown targeting, host, active tab, frame, allowlist and detach on failure');
})();
