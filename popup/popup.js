document.addEventListener('DOMContentLoaded', async () => {
  const fillFormBtn = document.getElementById('fillFormBtn');
  const newProfileBtn = document.getElementById('newProfileBtn');
  const profileForm = document.getElementById('profileForm');
  const saveProfileBtn = document.getElementById('saveProfileBtn');
  const cancelProfileBtn = document.getElementById('cancelProfileBtn');
  const deleteProfileBtn = document.getElementById('deleteProfileBtn');

  const statusText = document.getElementById('statusText');
  const fieldsFound = document.getElementById('fieldsFound');
  const fieldsFilled = document.getElementById('fieldsFilled');
  const fieldsMissing = document.getElementById('fieldsMissing');
  const fillTime = document.getElementById('fillTime');
  const missingFieldsList = document.getElementById('missingFieldsList');
  const scanTime = document.getElementById('scanTime');
  const domWritesTime = document.getElementById('domWritesTime');
  const completedTime = document.getElementById('completedTime');
  const detectedTime = document.getElementById('detectedTime');
  const clickedTime = document.getElementById('clickedTime');

  function navigate(id) {
    for (const panel of document.querySelectorAll('main')) panel.hidden = panel.id !== id;
    for (const button of document.querySelectorAll('nav button')) {
      button.setAttribute('aria-pressed', String(button.dataset.page === id));
    }
  }
  for (const button of document.querySelectorAll('nav button')) {
    button.onclick = () => navigate(button.dataset.page);
  }
  byId('search').oninput = () => {
    const query = byId('search').value.trim().toLowerCase();
    for (const link of byId('services').children) {
      link.hidden = !link.firstChild.textContent.toLowerCase().includes(query);
    }
    byId('noResults').hidden = !!byId('services').querySelector('a:not([hidden])');
  };

  let currentProfiles = [];
  const dob = document.getElementById('pdob');
  const age = document.getElementById('page');
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  dob.max = today();
  function ageNow(date) {
    const now = today();
    return String(Number(now.slice(0, 4)) - Number(date.slice(0, 4)) - (now.slice(5) < date.slice(5)));
  }
  function updateAge() {
    age.readOnly = !!dob.value;
    if (dob.value) age.value = ageNow(dob.value);
  }
  dob.addEventListener('input', updateAge);

  function mobileDigits(value) {
    return String(value || '').trim().replace(/[()\s-]/g, '').replace(/^(?:\+?91|0)(?=\d{10}$)/, '');
  }

  function selectedProfiles() {
    const selected = currentProfiles.filter((p, i) => document.querySelectorAll('.profile-checkbox')[i]?.checked)
      .map(p => p.dob ? { ...p, age: ageNow(p.dob) } : {...p});
    const self = currentProfiles.find(p => p.id === byId('self').value);
    if (self && selected.length) {
      for (const k of ['mobile','email','address','address2','city','state','country','pincode']) selected[0][k] = self[k] || selected[0][k] || '';
    }
    for (const p of selected) {
      p.mobile = mobileDigits(p.mobile);
      if (p.idType === 'Aadhaar' && !/^\d{12}$/.test(p.idNumber)) p.idNumber = '';
    }
    return selected;
  }

  function renderCopies() {
    const copies = document.getElementById('copies');
    const total = document.querySelectorAll('.profile-checkbox:checked').length;
    byId('count').textContent = currentProfiles.length ? total + ' selected' : '';
    fillFormBtn.disabled = byId('pasteMode').disabled = !total;
    byId('self').disabled = !currentProfiles.length;
    copies.replaceChildren();
    for (const profile of selectedProfiles()) {
      const heading = document.createElement('div');
      heading.textContent = profile.name;
      copies.append(heading);
      for (const [key, value] of Object.entries(profile)) {
        if (!value || key === 'id') continue;
        const button = document.createElement('button');
        const label = ({ idNumber: 'ID number', idType: 'ID type', dob: 'Birth date' })[key] || key;
        button.textContent = label;
        button.onclick = async () => {
          try {
            await navigator.clipboard.writeText(String(value));
            button.textContent = 'Copied';
          } catch {
            button.textContent = 'Copy failed';
          }
          setTimeout(() => { button.textContent = label; }, 1200);
        };
        copies.append(button);
      }
    }
    if (!copies.childElementCount) copies.textContent = 'Select a pilgrim first.';
  }

  function proofDefaults(profile) {
    const type = profile.idType?.trim();
    if (type && !/^a+dh?a+r(?:\s*card)?$/i.test(type)) return profile;
    const digits = String(profile.idNumber || '').replace(/[\s-]/g, '');
    return {...profile, idType:'Aadhaar', idNumber:digits};
  }

  let families = [];
  let addingMember = false;
  const familyPick = byId('families');
  const memberIds = () => [...byId('members').querySelectorAll('input:checked')].map(el=>el.value);
  function countMembers() {
    const count = memberIds().length;
    const size = byId('familySize');
    byId('familyCount').textContent = count + ' of ' + (size.value || '—') + ' selected';
    byId('familySave').disabled = !size.validity.valid || count !== size.valueAsNumber;
  }
  function renderMembers(ids) {
    const list = byId('members');
    list.replaceChildren();
    for (const p of currentProfiles) {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = p.id;
      box.checked = ids.includes(p.id);
      box.onchange = countMembers;
      label.append(box, p.name);
      list.append(label);
    }
    countMembers();
  }
  function startFamily() {
    byId('familyName').value = families.length ? 'Family ' + (families.length + 1) : 'My family';
    byId('familySize').value = '4';
    renderMembers(selectedProfiles().slice(0,4).map(p=>p.id));
    navigate('family');
    byId('familyName').select();
  }
  byId('familySize').oninput = countMembers;
  byId('familyBtn').onclick = startFamily;
  byId('familyCancel').onclick = () => navigate('pilgrims');
  byId('addMember').onclick = () => {
    addingMember = !ProfileStorage.locked;
    openEditForm(null);
  };
  async function useFamily(group,save) {
    const ids = group.ids;
    const values = {selectedProfileIds:ids,selfId:ids[0]};
    if (save) values.families = [...families,group];
    await chrome.storage.local.set(values);
    await loadProfiles();
    navigate('pilgrims');
    familyPick.value = group.id;
  }
  familyPick.onchange = async () => {
    const group = families.find(f=>f.id===familyPick.value);
    if (group) await useFamily(group,false);
  };
  byId('familySave').onclick = async () => {
    const name = byId('familyName');
    const title = name.value.trim();
    name.setCustomValidity(!title ? 'Enter a family name.' :
      families.some(f=>f.name.toLowerCase()===title.toLowerCase()) ? 'Use a different family name.' : '');
    if (!name.reportValidity()) return;
    byId('familySave').disabled = true;
    try { await useFamily({id:crypto.randomUUID(), name:title, ids:memberIds()},true); }
    catch { byId('familyCount').textContent = 'Could not save family. Check local storage.'; }
    finally { byId('familySave').disabled = false; }
  };

  async function loadProfiles() {
    currentProfiles = (await ProfileStorage.getProfiles()).map(proofDefaults);
    const selection = await chrome.storage.local.get(['selectedProfileIds','selfId','families']);
    families = (selection.families || []).filter(f=>f.ids.every(id=>currentProfiles.some(p=>p.id===id)));
    familyPick.replaceChildren(new Option('Select family…',''));
    for (const family of families) {
      const first = currentProfiles.find(p => p.id === family.ids[0]);
      const label = first?.name?.trim() || family.name;
      familyPick.add(new Option(label + ' (' + family.ids.length + ')', family.id));
    }
    familyPick.hidden = !families.length;
    familyPick.value = families.find(f=>selection.selfId===f.ids[0] &&
      JSON.stringify(selection.selectedProfileIds)===JSON.stringify(f.ids))?.id || '';
    const self = byId('self');
    self.replaceChildren(new Option('First selected',''));
    currentProfiles.forEach(p => self.add(new Option(p.name,p.id)));
    self.value = currentProfiles.some(p => p.id === selection.selfId) ? selection.selfId : '';
    self.onchange = async () => {
      familyPick.value = '';
      renderCopies();
      await chrome.storage.local.set({selfId:self.value});
    };
    const selectedProfileIds = selection.selectedProfileIds || [];
    const profileList = document.getElementById('profileList');
    profileList.innerHTML = '';
    renderCopies();
    
    if (currentProfiles.length === 0) {
      profileList.innerHTML = '<div class="empty"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7m2 4q4 1 4 6"/></svg><strong>Add your first pilgrim</strong><span>Save a profile to fill your details across TTD services.</span><button class="primary-btn">＋ Add pilgrim</button><button class="secondary-btn">＋ Add family</button></div>';
      profileList.querySelector('.secondary-btn').onclick = startFamily;
      profileList.querySelector('button').onclick = () => openEditForm(null);
      return;
    }

    currentProfiles.forEach((p, i) => {
      const item = document.createElement('div');
      item.className = 'profile-item';
      
      const lbl = document.createElement('label');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.value = p.id;
      chk.className = 'profile-checkbox';
      chk.checked = selectedProfileIds.length > 0
        ? selectedProfileIds.includes(p.id)
        : i === 0;
      chk.addEventListener('change', async () => {
        familyPick.value = '';
        const selected = Array.from(document.querySelectorAll('.profile-checkbox:checked'))
          .map(checkbox => checkbox.value);
        renderCopies();
        await chrome.storage.local.set({ selectedProfileIds: selected });
      });
      
      lbl.appendChild(chk);
      const person = document.createElement('span');
      person.textContent = p.name || 'Unnamed';
      const info = document.createElement('small');
      info.textContent = [p.gender, p.dob ? ageNow(p.dob) : p.age, p.idType].filter(Boolean).join(' · ');
      person.append(info);
      lbl.append(person);
      
      const editBtn = document.createElement('button');
      editBtn.className = 'edit-btn';
      editBtn.title = 'Edit ' + p.name;
      // Inline SVG for edit icon
      editBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`;
      editBtn.onclick = () => openEditForm(p);

      item.appendChild(lbl);
      item.appendChild(editBtn);
      profileList.appendChild(item);
    });
    renderCopies();
  }

  await loadProfiles();

  bindSettings(loadProfiles);
  bindInvites(loadProfiles);

  const proofType = byId('pidType');
  const number = byId('pidNumber');
  function showProofChoice(show) {
    proofType.hidden = !show;
    byId('changeProof').setAttribute('aria-expanded', String(show));
    byId('changeProof').textContent = show ? 'Done' : 'Change ID type';
    const aadhaar = proofType.value === 'Aadhaar';
    const label = proofType.selectedOptions[0]?.text || 'ID';
    byId('proofLabel').textContent = label + ' number';
    number.placeholder = aadhaar ? '12-digit Aadhaar number' : label + ' number';
    number.inputMode = aadhaar ? 'numeric' : 'text';
    number.setCustomValidity('');
  }
  byId('changeProof').onclick = () => {
    showProofChoice(proofType.hidden);
    (proofType.hidden ? number : proofType).focus();
  };
  proofType.onchange = () => {
    number.value = '';
    showProofChoice(false);
    number.focus();
  };

  function openEditForm(p) {
    if (ProfileStorage.locked) {
      navigate('settings');
      byId('lockBox').open = true;
      byId('lockStatus').textContent = 'Unlock before editing profiles.';
      byId('password').focus();
      return;
    }
    document.querySelectorAll('header,nav,main').forEach(el => el.inert = true);
    profileForm.classList.remove('hidden');
    profileForm.querySelector('.modal-content').scrollTop = 0;
    byId('pname').focus();
    const formTitle = document.getElementById('formTitle');
    if (formTitle) formTitle.textContent = p ? 'Edit Profile' : 'New Profile';
    
    for (const key of ['id','name','gender','age','dob','idType','idNumber','language','mobile','email','address','address2','city','state','country','pincode']) {
      document.getElementById('p' + key).value = p?.[key] || '';
    }
    proofType.value = p?.idType || "Aadhaar";
    showProofChoice(false);
    updateAge();
    deleteProfileBtn.style.display = p ? 'block' : 'none';
  }

  function closeEditor() {
    profileForm.classList.add('hidden');
    document.querySelectorAll('header,nav,main').forEach(el => el.inert = false);
    if (addingMember) { addingMember = false; byId('addMember').focus(); return; }
    (document.querySelector('.empty button') || newProfileBtn).focus();
  }

  newProfileBtn.addEventListener('click', () => openEditForm(null));

  cancelProfileBtn.addEventListener('click', () => {
    closeEditor();
  });

  saveProfileBtn.addEventListener('click', async () => {
    const name = document.getElementById('pname');
    name.setCustomValidity(name.value.trim() ? '' : 'Enter a pilgrim name');
    if (!name.reportValidity() || !dob.reportValidity() || !age.reportValidity()) return;
    const proof = byId('pidNumber');
    const type = byId('pidType').value;
    const format = {Aadhaar:/^[0-9]{12}$/, PAN:/^[A-Z]{5}[0-9]{4}[A-Z]$/i}[type];
    proof.value = type === 'Aadhaar' ? proof.value.replace(/[\s-]/g, '') : proof.value.trim();
    proof.setCustomValidity(proof.value && (!type || (format && !format.test(proof.value))) ? (type === 'Aadhaar' ? 'Enter all 12 Aadhaar digits.' : 'Check the ID number.') : '');
    byId('pmobile').value = mobileDigits(byId('pmobile').value);
    if (![proof,byId('pmobile'),byId('pemail'),byId('ppincode')].every(el => el.reportValidity())) return;
    const p = {
      dob: dob.value,
      address2: byId('paddress2').value,
      address: document.getElementById('paddress').value,
      id: document.getElementById('pid').value || undefined,
      name: document.getElementById('pname').value,
      gender: document.getElementById('pgender').value,
      age: document.getElementById('page').value,
      idType: document.getElementById('pidType').value,
      idNumber: document.getElementById('pidNumber').value,
      language: byId('planguage').value.trim(),
      mobile: document.getElementById('pmobile').value,
      email: document.getElementById('pemail').value,
      city: document.getElementById('pcity').value,
      state: document.getElementById('pstate').value,
      country: document.getElementById('pcountry').value,
      pincode: document.getElementById('ppincode').value
    };
    let savedId;
    try { savedId = await ProfileStorage.saveProfile(p); }
    catch { alert('Could not save. Check the ID lock and browser storage.'); return; }
    await loadProfiles();
    if (addingMember) renderMembers([...memberIds(),savedId]);
    closeEditor();
  });

  deleteProfileBtn.addEventListener('click', async () => {
    const id = document.getElementById('pid').value;
    if (id && window.confirm('Delete this profile?')) {
      await ProfileStorage.deleteProfile(id);
      await loadProfiles();
    }
    closeEditor();
  });

  async function sendPageMessage(tabId, message) {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (error) {
      if (message.action !== 'checkPage') throw error;
      await chrome.scripting.executeScript({
        target: { tabId },
        files: chrome.runtime.getManifest().content_scripts[0].js
      });
      return chrome.tabs.sendMessage(tabId, message);
    }
  }

  fillFormBtn.onclick = () => fill(false);
  byId('pasteMode').onclick = () => fill(true);
  async function fill(pasteMode) {
    const profiles = selectedProfiles();
    if (profiles.length === 0) {
      statusText.textContent = "Select at least 1 profile";
      return;
    }
    
    byId('pasteMode').disabled = fillFormBtn.disabled = true;
    statusText.classList.remove('ready');
    document.querySelector('.stats-grid').hidden = true;
    fillTime.textContent = missingFieldsList.textContent = '';

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;
      
      statusText.textContent = "Filling form...";
      
      const response = await sendPageMessage(tab.id, {
        action: 'fillForm', pasteMode,
        profiles
      });
      
      if (response?.pasteMode) {
        statusText.textContent = response.remaining ? 'Click Paste on TTD, then Ctrl+V or ⌘V' : 'Check selected rows and saved fields';
        missingFieldsList.textContent = 'Use Select for choices. Esc hides controls.' + (ProfileStorage.locked ? ' IDs locked.' : '');
      } else if (response && response.success) {
        statusText.textContent = response.stats.missingCount ? "Check red fields on TTD" : "Review all fields on TTD";
        document.querySelector('.stats-grid').hidden = false;
        statusText.classList.toggle('ready', !response.stats.missingCount);
        fieldsFound.textContent = response.stats.found;
        fieldsFilled.textContent = response.stats.filled;
        fieldsMissing.textContent = response.stats.missingCount;
        fillTime.textContent = response.stats.duration.toFixed(2) + " ms";
        missingFieldsList.textContent = response.stats.missingFields.length
          ? `Issues: ${response.stats.missingFields.join(', ')}`
          : '';
        scanTime.textContent = response.stats.timing.scan.toFixed(2) + ' ms';
        domWritesTime.textContent = response.stats.timing.domWrites.toFixed(2) + ' ms';
        completedTime.textContent = response.stats.timing.fieldsCompletedAt.toFixed(2) + ' ms';
        detectedTime.textContent = response.stats.timing.formDetectedAt === null
          ? '--'
          : response.stats.timing.formDetectedAt.toFixed(2) + ' ms';
        clickedTime.textContent = response.stats.timing.fillReceivedAt.toFixed(2) + ' ms';
      } else {
        statusText.textContent = response?.error || "Error or no form detected.";
      }
    } catch (e) {
      statusText.textContent = "Open TTD pilgrim details or use Copy.";
    } finally {
      byId('pasteMode').disabled = fillFormBtn.disabled = false;
    }
  }

  function renderQueue(tabId,state) {
    const n = state.seconds;
    const timer = Number.isInteger(n) ? Math.floor(n/60)+':'+String(n%60).padStart(2,'0') : 'waiting';
    statusText.textContent = 'TTD queue · ' + timer;
    setTimeout(async () => {
      try {
        const next = await chrome.tabs.sendMessage(tabId,{action:'checkPage'});
        if (next?.queued) renderQueue(tabId,next);
        else statusText.textContent = next?.isSupported ? 'TTD · '+next.count+' pilgrim rows' : 'Check the TTD booking tab.';
      } catch { statusText.textContent = 'Reopen TicketAssist after navigation.'; }
    },1000);
  }

  // Check initial status on open
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      const res = await sendPageMessage(tab.id, { action: 'checkPage' });
      if (res?.load) byId('speed').textContent = 'Page load ' + (res.load / 1000).toFixed(2) + ' s · ' +
        (res.load > 3500 ? 'Pause large downloads and close unused tabs.' : 'Full navigation time, excluding later service changes.');
      if (res?.serviceLoad) byId('speed').textContent = 'Service navigation to first paint ~' +
        (res.serviceLoad / 1000).toFixed(2) + ' s. ' + byId('speed').textContent;
      if (res?.queued) return renderQueue(tab.id,res);
      if (res && res.isSupported) {
        statusText.classList.add("ready");
        statusText.textContent = `TTD · ${res.count} pilgrim row${res.count === 1 ? "" : "s"}`;
      } else {
        statusText.textContent = "Open a TTD booking form";
      }
    }
  } catch (e) {
    statusText.textContent = "Open a TTD service to begin.";
  }
});
