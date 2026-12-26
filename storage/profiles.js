// Only the open popup holds the non-extractable decryption key.
const ProfileStorage = (() => {
  let key, vault;
  const bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const encode = text => new TextEncoder().encode(text);
  async function derive(password, salt) {
    const base = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', salt:new Uint8Array(salt), iterations:600000, hash:'SHA-256'},
      base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  }
  async function seal(secret, id, value) {
    const iv = bytes(12);
    const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode(id)}, secret, encode(value));
    return {iv:[...iv], data:[...new Uint8Array(encrypted)]};
  }
  async function open(secret, id, record) {
    const raw = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv),additionalData:encode(id)},
      secret, new Uint8Array(record.data));
    return new TextDecoder().decode(raw);
  }
  async function stored() {
    const data = await chrome.storage.local.get(['profiles','vault']);
    if (JSON.stringify(vault) !== JSON.stringify(data.vault)) key = null;
    vault = data.vault;
    return data.profiles || [];
  }
  // IndexedDB can persist a non-exportable CryptoKey without storing it with the profiles.
  let deviceKey;
  async function localKey() {
    if (deviceKey) return deviceKey;
    const candidate = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    deviceKey = await new Promise((resolve,reject)=>{
      const req = indexedDB.open('ticketassist-keys',1);
      req.onupgradeneeded = () => req.result.createObjectStore('keys');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db=req.result;
        const tx=db.transaction('keys','readwrite');
        const store=tx.objectStore('keys');
        const get=store.get('ids');
        get.onsuccess=()=>{ if(!get.result) store.add(candidate,'ids'); };
        tx.oncomplete=()=>{db.close(); resolve(get.result||candidate);};
        tx.onabort=()=>{db.close(); reject(tx.error);};
      };
    });
    return deviceKey;
  }
  // Keep the previous three versions in this Chrome profile. IDs stay sealed
  // under their existing device or password key inside the encrypted copy.
  const recoveryKeys=['profiles','families','selectedProfileIds','selfId','activeFamilyId'];
  async function saveChanges(patch){
    const store=chrome.storage.local;
    if(!('families' in patch||'profiles' in patch)||!(await store.get('autoBackup')).autoBackup)
      return store.set(patch);
    const state=await store.get([...recoveryKeys,'vault','recovery','autoBackup']);
    if(!state.autoBackup||!state.profiles?.length)return store.set(patch);
    const data=Object.fromEntries(recoveryKeys.map(k=>[k,state[k]]));
    const id=crypto.randomUUID();
    const payload=await seal(await localKey(),'recovery:'+id,JSON.stringify({data,salt:state.vault?.salt||null}));
    const snapshot={id,at:Date.now(),people:data.profiles.length,groups:data.families?.length||0,payload};
    const recovery=[snapshot,...(state.recovery||[]).slice(0,2)];
    await store.set({...patch,recovery});
  }
  async function restoreSnapshot(id){
    await stored();
    requireUnlocked();
    const {recovery=[],autoBackup}=await chrome.storage.local.get(['recovery','autoBackup']);
    const item=recovery.find(record=>record.id===id);
    if(!autoBackup||!item)throw Error('Recovery point unavailable.');
    const {data,salt}=JSON.parse(await open(await localKey(),'recovery:'+id,item.payload));
    await stored();
    requireUnlocked();
    if(JSON.stringify(salt)!==JSON.stringify(vault?.salt||null))throw Error('Lock changed.');
    await saveChanges({profiles:data.profiles,families:data.families||[],selfId:data.selfId||'',
      selectedProfileIds:data.selectedProfileIds??data.profiles.slice(0,1).map(p=>p.id),
      activeFamilyId:data.activeFamilyId??'',familyUndo:null});
  }
  async function protectUndo(group,index){
    return seal(await localKey(),'family-undo-v1',JSON.stringify({group,index}));
  }
  async function readUndo(record){
    return JSON.parse(await open(await localKey(),'family-undo-v1',record));
  }
  async function protect(profile,secret) {
    const {idNumber,sealedId,...p}=profile;
    if(idNumber)p.sealedId=await seal(secret||await localKey(),p.id,idNumber);
    return p;
  }
  function checkDuplicates(incoming,existing) {
    const seen=new Set();
    const number=p=>!p.idType||/^a+dh?a+r(?:\s*card)?$/i.test(p.idType.trim()) ?
      String(p.idNumber||'').replace(/[\s-]/g,'') : '';
    for(const p of existing)seen.add(number(p));
    for(const p of incoming){
      const id=number(p);
      if(id&&seen.has(id))throw Error('Duplicate Aadhaar. Use the saved pilgrim instead.');
      seen.add(id);
    }
  }
  async function getProfiles() {
    let profiles=await stored();
    if(!vault&&profiles.some(p=>p.idNumber)){
      profiles=await Promise.all(profiles.map(p=>p.idNumber?protect(p):p));
      await chrome.storage.local.set({profiles});
    }
    return Promise.all(profiles.map(async ({sealedId,...p})=>{
      if(sealedId)p.idNumber=vault&&!key?'':await open(vault?key:await localKey(),p.id,sealedId);
      return p;
    }));
  }
  function requireUnlocked(){
    if(vault&&!key)throw Error('Unlock IDs in Settings first.');
  }
  async function prepareFamily(members) {
    const existing=await getProfiles();
    requireUnlocked();
    checkDuplicates(members,existing);
    return Promise.all(members.map(p=>protect({...p,id:crypto.randomUUID()},key)));
  }
  async function saveProfile(profile) {
    const existing=await getProfiles();
    requireUnlocked();
    checkDuplicates([profile],existing.filter(p=>p.id!==profile.id));
    const profiles=await stored();
    requireUnlocked();
    const p=await protect({...profile,id:profile.id||crypto.randomUUID()},key);
    const index=profiles.findIndex(item=>item.id===p.id);
    if(index<0)profiles.push(p);
    else profiles[index]=p;
    await saveChanges({profiles});
    return p.id;
  }
  // Compare membership independently of booking order. Never sort the saved IDs.
  function uniqueFamilies(groups,preferredIds=[],selfId){
    const seen=new Map();
    for(const group of groups){
      const membership=JSON.stringify([...new Set(group.ids)].sort());
      const preferred=group.ids[0]===selfId && JSON.stringify(group.ids)===JSON.stringify(preferredIds);
      if(!seen.has(membership)||preferred)seen.set(membership,group);
    }
    return [...seen.values()];
  }
  async function loadSelection(extra=[]){
    const data=await chrome.storage.local.get(['families','selectedProfileIds','selfId','activeFamilyId',...extra]);
    const groups=data.families||[];
    data.families=uniqueFamilies(groups,data.selectedProfileIds,data.selfId);
    if(data.families.length!==groups.length)await chrome.storage.local.set({families:data.families});
    return data;
  }
  async function backup(password) {
    const profiles=await getProfiles();
    requireUnlocked();
    if(password.length<10)throw Error('Use at least 10 characters.');
    const {families=[]}=await chrome.storage.local.get(['families']);
    const salt=bytes(16);
    const payload=await seal(await derive(password,salt),'TicketAssist-1',JSON.stringify({profiles,families}));
    return JSON.stringify({version:1,salt:[...salt],payload});
  }
  async function restore(text,password) {
    const file=JSON.parse(text);
    if(file.version!==1||file.salt?.length!==16)throw Error('Invalid backup.');
    const raw=await open(await derive(password,file.salt),'TicketAssist-1',file.payload);
    const {profiles,families}=JSON.parse(raw);
    if(!Array.isArray(profiles)||!Array.isArray(families)||profiles.some(p=>typeof p.name!=='string'||typeof p.id!=='string'||!p.id))
      throw Error('Invalid backup.');
    const existing=await getProfiles();
    requireUnlocked();
    const groups=(await chrome.storage.local.get(['families'])).families||[];
    const ids=new Map(), added=[];
    for(const p of profiles){
      if(ids.has(p.id))throw Error('Invalid backup.');
      const same=existing.find(q=>q.id===p.id);
      if(same&&(same.idNumber||'')!==(p.idNumber||''))throw Error('Profile conflict. No changes made.');
      const id=p.id;
      ids.set(p.id,id);
      if(!same)added.push({...p,id});
    }
    checkDuplicates(added,existing);
    const merged=[...groups];
    for(const f of families){
      const members=f.ids.map(id=>ids.get(id)).filter(Boolean);
      if(!members.length)continue;
      const contact={};
      for(const field of ['mobile','email','address','address2','city','state','country','pincode']){
        const value=f.contact?.[field];
        if(typeof value==='string'&&value.trim())contact[field]=value.trim().slice(0,128);
      }
      merged.push({name:f.name,contact,gothram:typeof f.gothram==='string'?f.gothram.trim().slice(0,80):'',id:crypto.randomUUID(),ids:members});
    }
    const saved=await stored();
    requireUnlocked();
    const encrypted=await Promise.all(added.map(p=>protect(p,key)));
    await saveChanges({profiles:[...saved,...encrypted],families:uniqueFamilies(merged)});
    return added.length;
  }
  async function enable(password) {
    const profiles = await getProfiles();
    if (vault || password.length < 10) throw new Error('Use at least 10 characters.');
    const salt = [...bytes(16)];
    const secret = await derive(password,salt);
    const config = {salt, check:await seal(secret,'check','TicketAssist')};
    for (const p of profiles) {
      if (p.idNumber) p.sealedId = await seal(secret,p.id,p.idNumber);
      delete p.idNumber;
    }
    await chrome.storage.local.set({profiles,vault:config,recovery:[]});
    vault = config;
    key = secret;
  }
  async function unlock(password) {
    await stored();
    const secret = await derive(password,vault.salt);
    await open(secret,'check',vault.check);
    key = secret;
  }
  async function disable() {
    const profiles = await getProfiles();
    if (!key) throw new Error('Unlock first');
    await chrome.storage.local.set({profiles:await Promise.all(profiles.map(p=>protect(p))),vault:null,recovery:[]});
    key = vault = null;
  }
  async function deleteProfile(id) {
    const profiles = await stored();
    if (vault && !key) throw new Error('Unlock first');
    const {families=[],selectedProfileIds=[],selfId}=await chrome.storage.local.get(['families','selectedProfileIds','selfId']);
    const keep=other=>other!==id;
    const selected=selectedProfileIds.filter(keep);
    await saveChanges({
      profiles:profiles.filter(p=>keep(p.id)),
      families:uniqueFamilies(families.map(f=>({...f,ids:f.ids.filter(keep)})).filter(f=>f.ids.length),selected,selfId),
      selectedProfileIds:selected,selfId:selfId===id?selected[0]||'':selfId||''
    });
  }
  return {saveChanges,restoreSnapshot,protectUndo,readUndo,uniqueFamilies,loadSelection,backup,restore,getProfiles,prepareFamily,saveProfile,deleteProfile,enable,unlock,disable,
    lock() { key = null; }, get enabled() { return !!vault; }, get locked() { return !!vault && !key; }};
})();
