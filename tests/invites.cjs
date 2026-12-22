const fs=require('node:fs'), assert=require('node:assert/strict');
const src=fs.readFileSync('popup/invites.js','utf8').replace('return async function bindInvites(refresh)', 'globalThis.helpers={createInvite,decryptReply,api,validateFamily}; return async function bindInvites(refresh)');
const bind=eval(src+'\nbindInvites');
const {createInvite,decryptReply,api,validateFamily}=globalThis.helpers;
(async()=>{

 let stored,reader,tokenId;
 global.fetch=async(url,opts)=>{
   const data=JSON.parse(opts.body);
   if(url.endsWith('/create')){
     tokenId=data.token;reader=data.reader;
     return new Response(String(Date.now()+86400000));
   }
   assert.equal(data.token,tokenId);
   assert.equal(data.reader,reader);
   return new Response(stored);
 };
 const invite=await createInvite();
 const pub=await crypto.subtle.importKey('spki',Buffer.from(invite.link.split('#')[1].split('.')[1],'base64url'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const data={members:['Test One','Test Two','Test Three','Test Four'].map((name,i)=>({name,age:String(i+12),gender:i%2?'Male':'Female'})),mobile:'0000000000'};
 const aes=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,await crypto.subtle.exportKey('raw',aes));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,Buffer.from(JSON.stringify(data)));
 stored=[wrapped,iv,ciphertext].map(v=>Buffer.from(v).toString('base64url')).join('.');
 assert.deepEqual(await decryptReply(stored,invite),validateFamily(data));
 assert.throws(()=>validateFamily({...data,members:[]}));
 assert.throws(()=>validateFamily({...data,mobile:'123456789012'}));
 const nodes={},db={familyInvite:invite,profiles:[{id:'original'}],families:[]};
 global.document={querySelector:()=>({}),getElementById:id=>nodes[id]??={querySelectorAll:()=>[],click(){this.task=this.onclick()}}};
 global.chrome={storage:{local:{get:async()=>db,set:async v=>Object.assign(db,v),remove:async k=>delete db[k]}}};
 global.ProfileStorage={locked:false};
 await bind(async()=>{});
 await nodes.inviteCheck.task;
 document.getElementById('inviteTitle').value='Test family';
 await nodes.inviteSave.onclick();
 assert.equal(db.profiles.length,5);
 assert.equal(db.profiles[0].id,'original');
 assert.equal(db.families[0].ids.length,4);

 assert.equal(db.familyInvite,undefined);
 console.log('PASS invitation decryption, validation and four-person family import');
})();
