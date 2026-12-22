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
  async function getProfiles() {
    const profiles = await stored();
    return Promise.all(profiles.map(async ({sealedId,...p}) => {
      if (sealedId) p.idNumber = key ? await open(key,p.id,sealedId) : '';
      return p;
    }));
  }
  async function prepare(profile) {
    if (vault && !key) throw new Error('Unlock IDs before editing profiles.');
    const p = {...profile, id:profile.id || crypto.randomUUID()};
    if (vault) {
      if (p.idNumber) p.sealedId = await seal(key,p.id,p.idNumber);
      delete p.idNumber;
    }
    return p;
  }
  async function prepareFamily(members) {
    await stored();
    return Promise.all(members.map(prepare));
  }
  async function saveProfile(profile) {
    const profiles = await stored();
    const p = await prepare(profile);
    const index = profiles.findIndex(item => item.id === p.id);
    if (index < 0) profiles.push(p);
    else profiles[index] = p;
    await chrome.storage.local.set({profiles});
    return p.id;
  }
  async function enable(password) {
    const profiles = await stored();
    if (vault || password.length < 10) throw new Error('Use at least 10 characters.');
    const salt = [...bytes(16)];
    const secret = await derive(password,salt);
    const config = {salt, check:await seal(secret,'check','TicketAssist')};
    for (const p of profiles) {
      if (p.idNumber) p.sealedId = await seal(secret,p.id,p.idNumber);
      delete p.idNumber;
    }
    await chrome.storage.local.set({profiles,vault:config});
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
    await chrome.storage.local.set({profiles,vault:null});
    key = vault = null;
  }
  async function deleteProfile(id) {
    const profiles = await stored();
    if (vault && !key) throw new Error('Unlock first');
    await chrome.storage.local.set({profiles:profiles.filter(p => p.id !== id)});
  }
  return {getProfiles,prepareFamily,saveProfile,deleteProfile,enable,unlock,disable,
    lock() { key = null; }, get enabled() { return !!vault; }, get locked() { return !!vault && !key; }};
})();
