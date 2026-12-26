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
  for(const [field,max] of Object.entries({gothram:80,email:128,address:120,address2:120,city:64,state:64,country:64,pincode:6})){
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
      if(!validAadhaar(idNumber))throw Error('Pilgrim '+(ids.size+1)+' has an invalid Aadhaar checksum. Request a corrected reply using a new link.');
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
  const data=await store.get(['familyInvite','familyInvites','replyAlerts','replyReady']);
  let invites=(data.familyInvites||[data.familyInvite]).filter(i=>i&&i.expires>Date.now());
  let ready=data.replyReady||[];
  let invite=invites.find(i=>ready.includes(i.token))||invites[0], reply;
  const say=s=>$('Status').textContent=s;
  if(data.familyInvite||data.familyInvites?.length!==invites.length){
    await store.set({familyInvites:invites});
    if(data.familyInvite)await store.remove('familyInvite');
  }
  $('Alerts').checked=data.replyAlerts!==false;
  $('Alerts').onchange=()=>store.set({replyAlerts:$('Alerts').checked});
  function options(){
    $('Pick').replaceChildren(...invites.map((i,n)=>new Option(
      (ready.includes(i.token)?'Reply · ':'')+(i.label||'Link '+(n+1))+' · '+new Date(i.expires).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),i.token)));
    $('Pick').value=invite?.token||'';
    const count=invites.filter(i=>ready.includes(i.token)).length;
    document.querySelector('#invites summary').textContent=count?'Family replies · '+count+' ready':'Request family details'+(invites.length?' ('+invites.length+')':'');
  }
  chrome.storage.onChanged?.addListener(changes=>{
    if(changes.replyReady){ready=changes.replyReady.newValue||[]; options();}
  });
  function display(){
    options();
    $('Active').hidden=!invite;
    $('Review').hidden=!reply;
    $('Copy').hidden=$('Link').hidden=!!reply;
    $('Link').value=invite?.link||'';
    const first=reply?.[0];
    $('Names').textContent=reply?[
      ...reply.map(p=>[p.name,p.dob?p.dob.split('-').reverse().join('/')+' (age '+p.age+')':p.age,p.gender,p.idNumber?'•••• '+p.idNumber.slice(-4):''].filter(Boolean).join(' · ')),
      ...[first.mobile,first.gothram,first.email,first.address,first.address2,first.city,first.state,first.country,first.pincode].filter(Boolean)
    ].join('\n'):'';
    $('Save').textContent=reply?'Save family · '+first.name:'Save family';
  }
  function next(message){
    invites=invites.filter(i=>i.token!==invite.token);
    invite=invites[0];reply=null;
    display();say(message);
  }
  function on(name,fn){
    $(name).onclick=async ()=>{
      const buttons=document.getElementById('invites').querySelectorAll('button,select');
      buttons.forEach(b=>b.disabled=true);
      try{await fn()}catch(e){say(e.message || 'Please try again.')}
      finally{buttons.forEach(b=>b.disabled=false)}
    };
  }
  on('New',async()=>{
    say('Creating link…');
    const next=await createInvite();
    next.label=$('Label').value.trim()||'Link '+next.token.slice(0,5);
    const active=invites.filter(i=>i.expires>Date.now());
    await store.set({familyInvites:[next,...active]});
    invites=[next,...active]; invite=next;reply=null;
    $('Label').value='';
    display();say('Link ready. Expires '+new Date(invite.expires).toLocaleString());
  });
  on('Copy',async()=>{
    $('Link').select();
    await navigator.clipboard.writeText(invite.link);
    say('Copied. Share privately with one trusted person.');
  });
  $('Pick').onchange=()=>{
    invite=invites.find(i=>i.token===$('Pick').value);
    reply=null;display();$('Check').click();
  };
  on('Check',async()=>{
    say('Checking…');
    const box=await api('read',invite);
    if(!box)return say('Waiting for a reply. Expires '+new Date(invite.expires).toLocaleString());
    reply=await decryptReply(box,invite);
    if(!ready.includes(invite.token))ready.push(invite.token);
    display();say('Review before saving. The first pilgrim names this family.');
  });
  on('Cancel',async()=>{
    if(!confirm('Revoke this invitation and discard any reply?'))return;
    if(Date.now()<invite.expires) {
      try{await api('close',invite);}catch(e){if(e.message!=='Link expired or revoked.')throw e;}
    }
    await store.set({familyInvites:invites.filter(i=>i.token!==invite.token)});
    next('Link closed.');
  });
  on('Save',async()=>{
    if(!reply||Date.now()>=invite.expires)return say('Invitation expired or closed.');
    const added=await ProfileStorage.prepareFamily(reply.map(({gothram,...p})=>({...p,idType:'Aadhaar'})));
    const {profiles=[],families=[],familyInvites=[]}=await store.get(['profiles','families','familyInvites']);
    if(!familyInvites.some(i=>i.token===invite.token))return say('Link already closed.');
    const ids=added.map(p=>p.id);
    const old=invite, activeFamilyId=crypto.randomUUID();
    await ProfileStorage.saveChanges({activeFamilyId,profiles:[...profiles,...added],families:[...families,{id:activeFamilyId,name:reply[0].name,gothram:reply[0].gothram,ids}],
      selectedProfileIds:ids,selfId:ids[0],familyInvites:familyInvites.filter(i=>i.token!==old.token)});
    next('Family saved with shared contact details.');
    api('close',old).catch(()=>say('Saved. Remote reply expires automatically.'));
    await refresh();
  });
  display();
  if(invite)$('Check').click();
};
})();
