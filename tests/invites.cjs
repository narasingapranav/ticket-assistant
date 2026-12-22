const fs=require('node:fs'), assert=require('node:assert/strict');
const src=fs.readFileSync('popup/invites.js','utf8').replace('return async function bindInvites(refresh)', 'globalThis.helpers={createInvite,decryptReply,api,validateFamily,birthAge}; return async function bindInvites(refresh)');
const bind=eval(src+'\nbindInvites');
const {createInvite,decryptReply,api,validateFamily,birthAge}=globalThis.helpers;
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
 assert.equal(birthAge('1990-11-04','2026-11-03'),'35');
 assert.equal(birthAge('1990-11-04','2026-11-04'),'36');
 assert.equal(birthAge('2024-02-29','2024-02-29'),'0');
 for(const dob of ['2025-02-29','2099-01-01','1900-01-01','',undefined])assert.throws(()=>birthAge(dob,'2026-11-03'));
 const legacy={mobile:'',members:[{name:'Test',gender:'Male',age:'21'}]};
 assert.equal(validateFamily(legacy)[0].age,'21');
 assert.throws(()=>validateFamily(legacy,false,true));
 const invite=await createInvite();
 assert(invite.link.endsWith('.v3'));
 const pub=await crypto.subtle.importKey('spki',Buffer.from(invite.link.split('#')[1].split('.')[1],'base64url'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const data={members:['Test One','Test Two','Test Three','Test Four'].map((name,i)=>({name,idNumber:'00000000000'+i,dob:['2000-02-29','1982-12-31','1998-01-01','2012-07-15'][i],gender:i%2?'Male':'Female'})),mobile:'0000000000',email:'family@example.com',address:'Example road',address2:'Test lane',city:'Test City',state:'Test State',country:'India',pincode:'000000'};
 const aes=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,await crypto.subtle.exportKey('raw',aes));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,Buffer.from(JSON.stringify(data)));
 stored=[wrapped,iv,ciphertext].map(v=>Buffer.from(v).toString('base64url')).join('.');
 assert.deepEqual(await decryptReply(stored,invite),validateFamily(data,true));
 assert.equal(validateFamily(data)[0].idNumber,undefined);
 assert.throws(()=>validateFamily({...data,members:[data.members[0],data.members[0]]},true));
 assert.throws(()=>validateFamily({...data,members:[{...data.members[0],idNumber:'123'}]},true));
 assert.throws(()=>validateFamily({...data,pincode:'123'},true));
 assert.throws(()=>validateFamily({...data,members:[]}));
 assert.throws(()=>validateFamily({...data,mobile:'123456789012'}));
 global.Option=class {};
 const nodes={},db={familyInvite:invite,profiles:[{id:'original',name:'Existing'}],families:[]};
 global.document={querySelector:()=>({}),getElementById:id=>nodes[id]??={replaceChildren(){},querySelectorAll:()=>[],click(){this.task=this.onclick()}}};
 global.chrome={storage:{local:{get:async()=>db,set:async v=>Object.assign(db,v),remove:async k=>delete db[k]}}};
 global.ProfileStorage=eval(fs.readFileSync('storage/profiles.js','utf8')+'\nProfileStorage');
 await ProfileStorage.enable('temporary-test');
 ProfileStorage.lock();
 await bind(async()=>{});
 await nodes.inviteCheck.task;

 assert(nodes.inviteNames.textContent.includes('29/02/2000'));
 assert(nodes.inviteNames.textContent.includes('•••• 0001'));
 assert(!nodes.inviteNames.textContent.includes('000000000001'));
 await nodes.inviteSave.onclick();
 assert.equal(db.profiles.length,1);
 await ProfileStorage.unlock('temporary-test');
 await nodes.inviteSave.onclick();
 assert(db.profiles.slice(1).every(p=>p.sealedId&&!p.idNumber));
 const profiles=await ProfileStorage.getProfiles();
 for(const [i,p] of profiles.slice(1).entries()){
   assert.equal(p.idNumber,data.members[i].idNumber);
   assert.equal(p.dob,data.members[i].dob);
   for(const field of Object.keys(data).filter(k=>k!=='members'))assert.equal(p[field],data[field]);
 }
 assert.equal(db.profiles.length,5);
 assert.equal(db.profiles[0].id,'original');
 assert.equal(db.families[0].ids.length,4);

 assert.equal(db.familyInvite,undefined);
 assert.equal(db.families[0].name,'Test One');
 assert.equal(db.familyInvites.length,0);
 await assert.rejects(ProfileStorage.saveProfile(data.members[0]),/Duplicate/);
 const file=await ProfileStorage.backup('password-for-file');
 assert(!file.includes('Test One'));
 await assert.rejects(ProfileStorage.restore(file,'incorrect-password'));
 db.profiles=[];db.families=[];
 assert.equal(await ProfileStorage.restore(file,'password-for-file'),5);
 assert.equal(await ProfileStorage.restore(file,'password-for-file'),0);
 assert.equal(db.families.length,1);
 assert.equal(db.families[0].ids.length,4);
 assert.equal((await ProfileStorage.getProfiles())[1].idNumber,data.members[0].idNumber);
 assert(db.profiles[1].sealedId&&!db.profiles[1].idNumber);
 nodes.inviteLabel={value:'First'};
 await nodes.inviteNew.onclick();
 const first=db.familyInvites[0];
 nodes.inviteLabel.value='Second';
 await nodes.inviteNew.onclick();
 assert.equal(db.familyInvites.length,2);
 assert.equal(db.familyInvites[1].token,first.token);
 assert.equal(db.familyInvites[0].label,'Second');
 assert.notEqual(db.familyInvites[0].token,first.token);
 global.confirm=()=>true;
 await nodes.inviteCancel.onclick();
 assert.deepEqual(db.familyInvites,[first]);
 console.log('PASS multi-link creation and independent cancellation');
 console.log('PASS invitation decryption, masked review, ID lock and shared contact import');
})();
