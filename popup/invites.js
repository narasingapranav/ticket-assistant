const bindInvites = (() => {
const indiaToday=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
function birthAge(dob,today=indiaToday()){
  const invalid=()=>{ throw Error('Enter a valid date of birth for each pilgrim.'); };
  if(typeof dob!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(dob)||dob>today)invalid();
  const date=new Date(dob+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==dob)invalid();
  const age=Number(today.slice(0,4))-Number(dob.slice(0,4))-(today.slice(5)<dob.slice(5));
  if(age>125)invalid();
  return String(age);
}
function validateFamily(data,withIds=false,requireDob=false) {
  if (!Array.isArray(data?.members) || !data.members.length || data.members.length > 8 ||
      typeof data.mobile !== 'string' || !/^(?:[0-9]{10})?$/.test(data.mobile)) throw Error('Check the mobile number and group size.');
  const contact={mobile:data.mobile};
  for(const [field,max] of Object.entries({email:128,address:120,address2:120,city:64,state:64,country:64,pincode:6})){
    const value=data[field]??(field==='country'?'India':'');
    if(typeof value!=='string'||value.length>max||/[\x00-\x1F]/.test(value))throw Error('Check the shared contact details.');
    contact[field]=value.trim();
  }
  if(contact.email&&!/^[^\s@]+@[^\s@]+$/.test(contact.email))throw Error('Check the email address.');
  if(contact.pincode&&!/^\d{6}$/.test(contact.pincode))throw Error('Enter a six-digit PIN code.');
  const ids=new Set();
  return data.members.map(({name,age,dob,gender,idNumber})=>{
    if(requireDob||dob!==undefined)age=birthAge(dob);
    if (typeof name !== 'string' || !/^[\p{L}][\p{L}\p{M} .’'-]{0,79}$/u.test(name.trim()) ||
        typeof age !== 'string' || !/^(0|[1-9]\d{0,2})$/.test(age) || Number(age)>125 ||
        !['Male','Female','Transgender','Other'].includes(gender)) throw Error('Check names, ages and genders. Use letters for names.');
    if(withIds){
      if(typeof idNumber!=='string'||!/^[0-9]{12}$/.test(idNumber))throw Error('Enter 12 Aadhaar digits for each pilgrim.');
      if(ids.has(idNumber))throw Error('Two pilgrims have the same Aadhaar number.');
      ids.add(idNumber);
    }
    return {name:name.trim(),age,...(dob!==undefined?{dob}:{}),gender,...contact,...(withIds?{idNumber}:{})};
  });
}
const pack = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const unpack = s => Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
const rsa = {name:'RSA-OAEP',hash:'SHA-256'};

const origin='https://ticketassist-family.felinescout512.chatgpt.site';
async function api(path,{token,reader}) {
  const response=await fetch(origin+'/'+path,{method:'POST',credentials:'omit',redirect:'error',
    body:JSON.stringify({token,reader}),signal:AbortSignal.timeout(12000)});
  if(response.status===410) throw Error('Link expired or revoked.');
  if(!response.ok) throw Error('Family service unavailable. Try again later.');
  return response.text();
}
async function createInvite(){
  const keys=await crypto.subtle.generateKey({...rsa,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['encrypt','decrypt']);
  const secret=()=>pack(crypto.getRandomValues(new Uint8Array(32)));
  const token=secret(), reader=secret();
  const link=origin+'/#'+token+'.'+pack(await crypto.subtle.exportKey('spki',keys.publicKey))+'.v3';
  const privateKey=await crypto.subtle.exportKey('jwk',keys.privateKey);
  const expires=Number(await api('create',{token,reader}));
  if(!Number.isSafeInteger(expires)||expires<=Date.now())throw Error('Could not create link.');
  return {token,reader,link,privateKey,expires,version:3};
}
async function decryptReply(box,invite){
  const [wrapped,iv,ciphertext]=box.split('.').map(unpack);
  const key=await crypto.subtle.importKey('jwk',invite.privateKey,rsa,false,['decrypt']);
  const raw=await crypto.subtle.decrypt(rsa,key,wrapped);
  const aes=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},aes,ciphertext);
  return validateFamily(JSON.parse(new TextDecoder().decode(plain)),invite.version>=2,invite.version===3);
}
return async function bindInvites(refresh){
  const $=name=>document.getElementById('invite'+name);
  const store=chrome.storage.local;
  let {familyInvite:invite}=await store.get(['familyInvite']), reply;
  const say=s=>$('Status').textContent=s;
  function display(){
    $('New').hidden=!!invite;
    $('Active').hidden=!invite;
    $('Review').hidden=!reply;
    document.querySelector('#invites summary').textContent=reply?'Family reply ready · Review':'Request family details';
    $('Copy').hidden=$('Link').hidden=!!reply;
    $('Link').value=invite?.link||'';
    const first=reply?.[0];
    $('Names').textContent=reply?[
      ...reply.map(p=>[p.name,p.dob?p.dob.split('-').reverse().join('/')+' (age '+p.age+')':p.age,p.gender,p.idNumber?'•••• '+p.idNumber.slice(-4):''].filter(Boolean).join(' · ')),
      ...[first.mobile,first.email,first.address,first.address2,first.city,first.state,first.country,first.pincode].filter(Boolean)
    ].join('\n'):'';
    $('Privacy').hidden=!first?.idNumber||ProfileStorage.enabled;
  }
  async function finish(message){
    const old=invite;
    await store.remove('familyInvite');
    invite=reply=null;
    display();say(message);
    api('close',old).catch(()=>say(message+' Remote cleanup failed. Access expires automatically.'));
  }
  function on(name,fn){
    $(name).onclick=async ()=>{
      const buttons=document.getElementById('invites').querySelectorAll('button');
      buttons.forEach(b=>b.disabled=true);
      try{await fn()}catch(e){say(e.message || 'Please try again.')}
      finally{buttons.forEach(b=>b.disabled=false)}
    };
  }
  on('New',async()=>{
    say('Creating link…');
    const next=await createInvite();
    await store.set({familyInvite:next});
    invite=next;
    display();
    say('Link ready. Expires '+new Date(invite.expires).toLocaleString());
  });
  on('Copy',async()=>{
    $('Link').select();
    await navigator.clipboard.writeText(invite.link);
    say('Copied. Share privately with one trusted person.');
  });
  on('Check',async()=>{
    say('Checking…');
    const box=await api('read',invite);
    if(!box)return say((invite.version>=2?'Waiting for a reply. ':'Older link without Aadhaar. Revoke and recreate to include it. ')+'Expires '+new Date(invite.expires).toLocaleString());
    reply=await decryptReply(box,invite);
    display();say('Review before saving. Each person will be added as a new pilgrim.');
  });
  on('Cancel',async()=>{
    if(!confirm('Revoke this invitation and discard any reply?'))return;
    if(Date.now()<invite.expires)await api('close',invite);
    await store.remove('familyInvite');
    invite=reply=null;
    display();say('Link closed.');
  });
  on('Save',async()=>{
    const name=$('Title').value.trim();
    const {profiles=[],families=[],familyInvite}=await store.get(['profiles','families','familyInvite']);
    if(familyInvite?.token!==invite.token || Date.now()>=invite.expires)return say('Invitation expired or closed.');
    if(!name||families.some(f=>f.name.toLowerCase()===name.toLowerCase()))return say('Enter a unique family name.');
    if(ProfileStorage.locked)return say('Unlock IDs in Settings first.');
    const added=await ProfileStorage.prepareFamily(reply.map(p=>({...p,idType:'Aadhaar'})));
    const ids=added.map(p=>p.id);
    await store.set({profiles:[...profiles,...added],families:[...families,{id:crypto.randomUUID(),name,ids}],
      selectedProfileIds:ids,selfId:ids[0],familyInvite:null});
    await finish(invite.version>=2?'Family saved with shared contact details.':'Family saved. Add Aadhaar locally for each pilgrim.');
    await refresh();
  });
  display();
  if(invite){
    if(Date.now()>=invite.expires)await finish('Previous link expired.');
    else $('Check').click();
  }
};
})();
