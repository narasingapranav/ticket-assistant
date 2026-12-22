const assert=require('node:assert/strict');
const fs=require('node:fs');
const storage=Function(fs.readFileSync(require.resolve('../storage/profiles.js'),'utf8')+';return ProfileStorage')();
const a={id:'one',ids:['a','b','c','d']};
const b={id:'two',ids:['b','a','d','c']};
const c={id:'three',ids:['a','b','c']};
const data={families:[a,b,c],selectedProfileIds:b.ids,selfId:'b',monthly:true};
let writes=0;
global.chrome={storage:{local:{
  get:async keys=>Object.fromEntries(keys.map(k=>[k,structuredClone(data[k])])),
  set:async patch=>{assert.deepEqual(Object.keys(patch),['families']);writes++;Object.assign(data,patch)}
}}};
(async()=>{
  assert.deepEqual(storage.uniqueFamilies([a,b,c]),[a,c]);
  assert.deepEqual(storage.uniqueFamilies([a,{...a,id:'copy'}]),[a]);
  const result=await storage.loadSelection(['monthly']);
  assert.equal(result.monthly,true);
  assert.deepEqual(result.families,[b,c]);
  assert.deepEqual(data.families,[b,c]);
  assert.deepEqual(data.selectedProfileIds,['b','a','d','c']);
  await storage.loadSelection();
  assert.equal(writes,1);
  console.log('Family deduplication passed');
})();
