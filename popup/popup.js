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

  function selectedProfiles(forCheck=false) {
    const checked = new Set([...document.querySelectorAll('.profile-checkbox:checked')].map(el=>el.value));
    const selected = currentProfiles.filter(p=>checked.has(p.id))
      .map(p => p.dob ? { ...p, age: ageNow(p.dob) } : {...p});
    const self = currentProfiles.find(p => p.id === byId('self').value);
    const family=families.find(f=>f.id===familyPick.value);
    BookingMode.applyContact(selected,family,self);
    for (const p of selected) {
      p.mobile = mobileDigits(p.mobile);
      if (!forCheck && p.idType === 'Aadhaar' && !validAadhaar(p.idNumber)) p.idNumber = '';
    }
    return selected;
  }

  function readiness(profiles){
    const box=byId('readyBox');
    box.hidden=!profiles.length;
    const issues=BookingMode.issues(profiles,ProfileStorage.locked);
    const note=BookingMode.advice(profiles);
    box.classList.toggle('good',!issues.length);
    box.querySelector('summary').textContent=issues.length?'Booking check · '+issues.length+' to review':note?'Booking check · Basic details complete · 1 note':'Booking check · Basic details complete';
    byId('checks').textContent=[...issues,note,'Check any additional requirements on the service page.'].filter(Boolean).join('\n');
  }
  function renderCopies() {
    readiness(selectedProfiles(true));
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
        const label = ({ idNumber: 'ID number', idType: 'ID type', dob: 'Birth date', gothram: 'Gothram' })[key] || key;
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
  let editingFamily;
  const familyPick = byId('families');
  const memberIds = () => [...byId('members').querySelectorAll('input:checked')].map(el=>el.value);
  const leadName=ids=>currentProfiles.find(p=>p.id===ids[0])?.name?.trim()||'Family';
  const contactInputs=[...byId('familyContact').querySelectorAll('[data-contact]')];
  function contactDefaults(){
    const lead=currentProfiles.find(p=>p.id===memberIds()[0]);
    for(const input of contactInputs)input.placeholder=lead?.[input.dataset.contact]||'';
  }
  function setContact(values={}){
    for(const input of contactInputs){
      input.value=values?.[input.dataset.contact]||'';
      input.setCustomValidity('');
    }
  }
  byId('clearContact').onclick=()=>setContact();
  for(const input of contactInputs)input.oninput=()=>input.setCustomValidity('');
  function readContact(){
    const contact={};
    for(const input of contactInputs){
      const field=input.dataset.contact;
      let value=input.value.trim();
      if(field==='mobile')value=mobileDigits(value);
      input.setCustomValidity(field==='mobile'&&input.value.trim()&&!/^\d{10}$/.test(value)
        ?'Enter a 10-digit mobile number.':field==='email'&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
        ?'Enter a valid email address.':'');
      if(!input.validity.valid){
        byId('familyContact').open=true;
        input.reportValidity();
        return null;
      }
      if(value)contact[field]=value;
    }
    return contact;
  }
  function countMembers(){
    contactDefaults();
    const count=memberIds().length;
    const size=byId('familySize');
    byId('familyCount').textContent=count+' of '+(size.value||'—')+' selected'+(count?' · Lead: '+leadName(memberIds()):'');
    byId('familySave').disabled=!count||!size.validity.valid||count!==size.valueAsNumber;
  }
  function ordered(profiles,ids){
    const byKey=new Map(profiles.map(p=>[p.id,p]));
    return [...ids.map(id=>byKey.get(id)).filter(Boolean),...profiles.filter(p=>!ids.includes(p.id))];
  }
  function renderMembers(ids){
    const list=byId('members');
    list.replaceChildren();
    let dragging;
    const clearDrop=()=>list.querySelectorAll('[data-drop]').forEach(el=>delete el.dataset.drop);
    function endDrag(){
      clearDrop();
      dragging?.classList.remove('moving');
      dragging=null;
    }
    for(const p of ordered(currentProfiles,ids)){
      const row=document.createElement('div');
      row.className='member-row';
      const grip=document.createElement('span');
      grip.className='grip';
      grip.draggable=true;
      grip.title='Drag to reorder, or use the arrows';
      grip.textContent='⠿';
      grip.ondragstart=event=>{
        event.dataTransfer.setData('application/x-ticketassist-move','member');
        event.dataTransfer.effectAllowed='move';
        dragging=row;
        row.classList.add('moving');
      };
      grip.ondragend=endDrag;
      row.ondragover=event=>{
        if(!dragging)return;
        event.preventDefault();
        clearDrop();
        if(dragging===row)return;
        const rect=row.getBoundingClientRect();
        row.dataset.drop=event.clientY<rect.top+rect.height/2?'before':'after';
      };
      row.ondrop=event=>{
        if(!dragging||!row.dataset.drop)return;
        event.preventDefault();
        list.insertBefore(dragging,row.dataset.drop==='before'?row:row.nextSibling);
        endDrag();
        countMembers();
      };
      row.append(grip);
      const label=document.createElement('label');
      const box=document.createElement('input');
      box.type='checkbox';box.value=p.id;box.checked=ids.includes(p.id);
      box.onchange=()=>{
        if(editingFamily)byId('familySize').value=Math.max(1,memberIds().length);
        countMembers();
      };
      label.append(box,p.name);row.append(label);
      for(const up of [true,false]){
        const move=document.createElement('button');
        move.className='text-btn';move.textContent=up?'↑':'↓';
        move.setAttribute('aria-label','Move '+p.name+(up?' up':' down'));
        move.onclick=()=>{
          const sibling=up?row.previousElementSibling:row.nextElementSibling;
          if(sibling)list.insertBefore(up?row:sibling,up?sibling:row);
          countMembers();
          move.focus();
        };
        row.append(move);
      }
      list.append(row);
    }
    if(editingFamily)byId('familySize').value=Math.max(1,ids.length);
    countMembers();
  }
  function startFamily(group){
    editingFamily=group?.ids?group:null;
    byId('familyHeading').textContent=editingFamily?'Edit family':'Add family';
    byId('familySize').value=editingFamily?.ids.length||4;
    setContact(editingFamily?.contact);
    byId('familyContact').open=true;
    byId('familyGothram').value=editingFamily?.gothram||'';
    renderMembers(editingFamily?.ids||selectedProfiles().slice(0,4).map(p=>p.id));
    navigate('family');
    byId('family').scrollTop=0;
    byId('familySize').focus();
  }
  byId('familySize').oninput=countMembers;
  byId('familyBtn').onclick=()=>startFamily();
  function disableFamilyActions(disabled){
    byId('editFamily').disabled=disabled;
    byId('deleteFamily').disabled=disabled;
  }
  const dialog=byId('deleteDialog');
  let pendingDelete;
  let removed=(await chrome.storage.local.get('familyUndo')).familyUndo;
  if(removed)notice('Last deleted family available to restore.');
  byId('dismissUndo').onclick=async()=>{
    if(removed){
      if(!confirm('Discard the last family undo? Saved pilgrims will stay intact.'))return;
      await chrome.storage.local.set({familyUndo:null});
      removed=null;
    }
    byId('familyNotice').hidden=true;
  };
  function notice(message){
    byId('familyMessage').textContent=message;
    byId('familyNotice').hidden=false;
    byId('undoFamily').hidden=!removed;
  }
  byId('deleteFamily').onclick=()=>{
    pendingDelete=families.find(f=>f.id===familyPick.value);
    if(!pendingDelete)return;
    byId('deleteLabel').textContent=familyPick.selectedOptions[0].text;
    byId('deleteMembers').replaceChildren(...pendingDelete.ids.map(id=>{
      const item=document.createElement('li');
      item.textContent=leadName([id]);
      return item;
    }));
    dialog.showModal();
  };
  byId('cancelDelete').onclick=()=>dialog.close();
  byId('confirmDelete').onclick=async()=>{
    const group=pendingDelete;
    if(!dialog.open||!group)return;
    dialog.close();
    disableFamilyActions(true);
    try{
      const {families:saved=[]}=await chrome.storage.local.get(['families']);
      const index=saved.findIndex(f=>f.id===group.id);
      if(index<0||JSON.stringify(saved[index].ids)!==JSON.stringify(group.ids)){
        await loadProfiles();
        return notice('Family changed. Review it before deleting.');
      }
      const familyUndo=await ProfileStorage.protectUndo(saved[index],index);
      await ProfileStorage.saveChanges({families:saved.filter(f=>f.id!==group.id),activeFamilyId:'',familyUndo});
      removed=familyUndo;
      await loadProfiles();
      notice('Family deleted. All pilgrims kept.');
    }catch{
      disableFamilyActions(!familyPick.value);
      notice('Check saved families before trying again.');
    }
  };
  byId('undoFamily').onclick=async()=>{
    if(!removed)return;
    byId('undoFamily').disabled=true;
    try{
      const {families:saved=[],profiles=[],familyUndo}=await chrome.storage.local.get(['families','profiles','familyUndo']);
      if(JSON.stringify(removed)!==JSON.stringify(familyUndo)){
        removed=familyUndo;
        return notice('Undo changed in another window. Check your saved families.');
      }
      const {group,index}=await ProfileStorage.readUndo(familyUndo);
      if(!group.ids.every(id=>profiles.some(p=>p.id===id))||saved.some(f=>f.id===group.id)||
          ProfileStorage.uniqueFamilies([...saved,group]).length===saved.length){
        await chrome.storage.local.set({familyUndo:null});
        removed=null;
        return notice('Members or groups changed. Check your saved families.');
      }
      saved.splice(index,0,group);
      await ProfileStorage.saveChanges({families:saved,familyUndo:null});
      removed=null;
      await loadProfiles();
      notice('Family restored.');
    }catch{notice('Could not restore family. Try again.');}
    finally{byId('undoFamily').disabled=false;}
  };
  byId('editFamily').onclick=()=>startFamily(families.find(f=>f.id===familyPick.value));
  byId('familyCancel').onclick=()=>navigate('pilgrims');
  byId('addMember').onclick=()=>{
    addingMember=!ProfileStorage.locked;
    openEditForm(null);
  };
  async function useFamily(group,save){
    const ids=group.ids;
    const values={activeFamilyId:group.id,selectedProfileIds:ids,selfId:ids[0]};
    if(save){
      const others=families.filter(f=>f.id!==group.id);
      values.families=ProfileStorage.uniqueFamilies([group,...others]);
    }
    await ProfileStorage.saveChanges(values);
    await loadProfiles();
    navigate('pilgrims');
    byId('pilgrims').scrollTop=0;
    familyPick.value=group.id;
    disableFamilyActions(false);
  }
  function showFamilies(selected){
    const term=byId('familySearch').value.trim().toLowerCase();
    const digits=/^[+()0-9 \-]+$/.test(term)?term.replace(/\D/g,''):'';
    const matches=families.filter(f=>f.ids.some(id=>{
      const p=currentProfiles.find(p=>p.id===id);
      return p.name.toLowerCase().includes(term)||!!digits&&(mobileDigits(p.mobile).includes(digits)||mobileDigits(f.contact?.mobile).includes(digits));
    }));
    familyPick.replaceChildren(new Option(matches.length?'All pilgrims':'No matching family',''));
    for(const f of matches)familyPick.add(new Option(leadName(f.ids)+' ('+f.ids.length+')',f.id));
    familyPick.value=matches.some(f=>f.id===selected)?selected:'';
    byId('familyTools').hidden=familyPick.hidden=!families.length;
    byId('familyActions').hidden=!familyPick.value;
    disableFamilyActions(!familyPick.value);
  }
  const familySearch=byId('familySearch');
  function toggleSearch(open){
    familySearch.hidden=!open;
    byId('findFamily').setAttribute('aria-expanded',String(open));
    if(open)familySearch.focus();
    else{
      familySearch.value='';
      showFamilies(familyPick.value);
    }
  }
  byId('findFamily').onclick=()=>toggleSearch(familySearch.hidden);
  familySearch.onkeydown=e=>{
    if(e.key==='Escape'){
      e.preventDefault();
      toggleSearch(false);
      byId('findFamily').focus();
    }
  };
  byId('familySearch').oninput=()=>{
    const previous=familyPick.value;
    showFamilies(previous);
    if(previous&&!familyPick.value)showAllPilgrims();
  };
  function showAllPilgrims(){
    const selectedProfileIds=[...document.querySelectorAll('.profile-checkbox:checked')].map(el=>el.value);
    byId('familyActions').hidden=true;
    renderProfiles({selectedProfileIds,selfId:byId('self').value});
    return chrome.storage.local.set({activeFamilyId:''});
  }
  familyPick.onchange=async()=>{
    const group=families.find(f=>f.id===familyPick.value);
    disableFamilyActions(!group);
    if(group)await useFamily(group,false);
    else await showAllPilgrims();
  };
  byId('familySave').onclick=async()=>{
    const ids=memberIds(),contact=readContact();
    if(!contact)return;
    byId('familySave').disabled=true;
    try{await useFamily({id:editingFamily?.id||crypto.randomUUID(),name:leadName(ids),ids,contact,gothram:byId('familyGothram').value.trim()},true);}
    catch{byId('familyCount').textContent='Could not save family. Check local storage.';}
    finally{countMembers();}
  };

  async function loadProfiles() {
    if(!(await chrome.storage.local.get('familyUndo')).familyUndo&&removed){
      removed=null;
      byId('familyNotice').hidden=true;
    }
    currentProfiles = (await ProfileStorage.getProfiles()).map(proofDefaults);
    const selection = await ProfileStorage.loadSelection();
    currentProfiles=ordered(currentProfiles,selection.selectedProfileIds||[]);
    families=(selection.families||[]).map(f=>({...f,ids:f.ids.filter(id=>currentProfiles.some(p=>p.id===id))})).filter(f=>f.ids.length);
    familySearch.value='';
    familySearch.hidden=true;
    byId('findFamily').setAttribute('aria-expanded','false');
    showFamilies(selection.activeFamilyId??families.find(f=>selection.selfId===f.ids[0] &&
      JSON.stringify(selection.selectedProfileIds)===JSON.stringify(f.ids))?.id);
    renderProfiles(selection);
  }
  const pilgrimSearch=byId('pilgrimSearch');
  function filterPilgrims(){
    const term=pilgrimSearch.value.trim().toLowerCase();
    const digits=/^[+()0-9 -]+$/.test(term)?mobileDigits(term):'';
    let matches=0,hiddenChecked=0;
    const people=new Map(currentProfiles.map(p=>[p.id,p]));
    for(const item of byId('profileList').querySelectorAll('.profile-item')){
      const checkbox=item.querySelector('input');
      const p=people.get(checkbox.value);
      item.hidden=!!term&&!p.name.toLowerCase().includes(term)&&!(digits&&mobileDigits(p.mobile).includes(digits));
      if(!item.hidden)matches++;
      else if(checkbox.checked)hiddenChecked++;
    }
    const status=byId('searchCount');
    status.hidden=!term;
    status.textContent=(matches?matches+' found':'No matching pilgrims')+
      (hiddenChecked?' · '+hiddenChecked+' selected outside results':'');
    byId('profileList').scrollTop=0;
  }
  pilgrimSearch.oninput=filterPilgrims;
  function renderProfiles(selection){
    pilgrimSearch.value='';
    byId('pilgrimFilter').hidden=!currentProfiles.length;
    byId('searchCount').hidden=true;
    const family=families.find(f=>f.id===familyPick.value);
    const visible=family?family.ids.map(id=>currentProfiles.find(p=>p.id===id)).filter(Boolean):currentProfiles;
    const self = byId('self');
    self.replaceChildren(new Option('First selected',''));
    visible.forEach(p => self.add(new Option(p.name,p.id)));
    self.value = visible.some(p => p.id === selection.selfId) ? selection.selfId : '';
    self.onchange = async () => {
      renderCopies();
      await chrome.storage.local.set({selfId:self.value,activeFamilyId:familyPick.value});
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

    visible.forEach((p, i) => {
      const item = document.createElement('div');
      item.className = 'profile-item';
      
      const lbl = document.createElement('label');
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.value = p.id;
      chk.className = 'profile-checkbox';
      chk.checked = Array.isArray(selection.selectedProfileIds)
        ? selectedProfileIds.includes(p.id)
        : i === 0;
      chk.addEventListener('change', async () => {
        const selected = Array.from(document.querySelectorAll('.profile-checkbox:checked'))
          .map(checkbox => checkbox.value);
        if(pilgrimSearch.value)filterPilgrims();
        renderCopies();
        await chrome.storage.local.set({ selectedProfileIds: selected,activeFamilyId:familyPick.value });
      });
      
      lbl.appendChild(chk);
      const person = document.createElement('span');
      person.textContent = p.name || 'Unnamed';
      const info = document.createElement('small');
      info.textContent = [p.gender, p.dob ? ageNow(p.dob) : p.age, p.idType].filter(Boolean).join(' · ');
      if(p.idType==='Aadhaar'&&p.idNumber&&!ProfileStorage.locked){
        const valid=validAadhaar(p.idNumber);
        info.textContent+=valid?' · Checksum passed':' · Check Aadhaar';
        if(!valid)info.classList.add('invalid-id');
      }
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
  function checkAadhaar(){
    const message=byId('aadhaarCheck');
    const digits=number.value.replace(/[\s-]/g,'');
    const active=proofType.value==='Aadhaar'&&!!digits;
    const valid=active&&validAadhaar(digits);
    const error=!active||valid?'':digits.length!==12?'Enter 12 Aadhaar digits.':'Check the Aadhaar number. Its format or checksum is incorrect.';
    number.setCustomValidity(error);
    message.textContent=active?error||'Aadhaar checksum passed':'';
    message.classList.toggle('invalid-id',!!error);
  }
  number.addEventListener('input',checkAadhaar);
  function showProofChoice(show) {
    proofType.hidden = !show;
    byId('changeProof').setAttribute('aria-expanded', String(show));
    byId('changeProof').textContent = show ? 'Done' : 'Change ID type';
    const aadhaar = proofType.value === 'Aadhaar';
    const label = proofType.selectedOptions[0]?.text || 'ID';
    byId('proofLabel').textContent = label + ' number';
    number.placeholder = aadhaar ? '12-digit Aadhaar number' : label + ' number';
    number.inputMode = aadhaar ? 'numeric' : 'text';
    checkAadhaar();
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
    if(type==='Aadhaar')checkAadhaar();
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
    saveProfileBtn.disabled=true;
    let savedId;
    try { savedId = await ProfileStorage.saveProfile(p); }
    catch (error) { alert(error.message || 'Could not save profile.'); return; }
    finally { saveProfileBtn.disabled=false; }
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
        statusText.closest('section').scrollIntoView({block:'nearest'});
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
