const AutofillEngine = {
  normalize(key, value) {
    let token = String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (key === 'idType') token = token.replace(/card$/, '').replace(/^a+dh?a+r$/, 'aadhaar')
      .replace(/^drivinglicense$/, 'drivinglicence').replace(/^voter$/, 'voterid');
    if (key === 'gender') token = ({ m: 'male', f: 'female' })[token] || token;
    return token;
  },

  async fill(profiles, adapter) {
    const start = performance.now();
    const source=location.href, retry=[];
    const stats = { found: 0, filled: 0, accepted: [], missingFields: [], timing: { domWrites: 0 } };
    const rows = adapter.scan();
    const specialEntry = adapter.isSpecialEntry?.();
    const ageChecks = [];
    for (const [i, profile] of profiles.entries()) {
      const issue = message => stats.missingFields.push('P' + (i + 1) + ' ' + message);
      const row = i === 0 ? rows[i] : adapter.scan()[i];
      if (!row) {
        issue('no matching row');
        continue;
      }
      const name = row.name[0];
      if (name.value && name.value.trim().toLowerCase() !== (profile.name || '').trim().toLowerCase()) {
        issue('different name already present');
        continue;
      }
      if (!profile.name?.trim()) {
        issue('save a name first');
        continue;
      }
      let proofReady = !row.idType;
      // Country selection enables photo proof on TTD and may rebuild the controls.
      const contactFirst = location.pathname === '/seva-dip/seva-dip-form' ||
        location.pathname.startsWith('/arjitha-seva/') || row.idType?.[0].matches(':disabled,[aria-disabled="true"]');
      const priority = contactFirst ? {email:-5,country:-4,state:-3,city:-2,pincode:-1} :
        {country:1,state:2,city:3,pincode:4};
      // Always resolve the proof type before writing a number, even in a reordered row.
      const keys = Object.keys(row).sort((a,b) =>
        (priority[a] ?? (a === 'idNumber' ? 0.5 : 0)) - (priority[b] ?? (b === 'idNumber' ? 0.5 : 0)));
      // Gender, proof and country changes can replace or enable age controls.
      for (const key of keys) {
        if (specialEntry && key === 'age') continue;
        const value = key === 'idType' ? profile.idType || 'Aadhaar' : profile[key];
        if (!value) {
          if (['name','age','dob','gender','idType','idNumber','mobile'].includes(key) || row[key][0].required) issue(key + ' not saved');
          continue;
        }
        if (key === 'idNumber' && !proofReady) {
          issue('check ID type first');
          continue;
        }
        let controls = row[key][0].isConnected ? row[key] : adapter.scan()[i]?.[key];
        if (['gender','idType','idNumber'].includes(key)) {
          for (let n=0; n<20 && (!controls || controls[0].matches(':disabled,[aria-disabled="true"]')); n++) {
            await new Promise(resolve=>setTimeout(resolve,50));
            controls = adapter.scan()[i]?.[key];
          }
        }
        if (!controls) {
          issue(key + ' unavailable');
          continue;
        }
        if (key === 'idNumber' && row.idType) {
          // TTD can rebuild a proof menu while enabling the number input.
          const live = adapter.scan()[i];
          const type = profile.idType || 'Aadhaar';
          if (!live?.idType || !live.idNumber || !this.proofMatches(live.idType,type) ||
              live.name[0].value.trim().toLowerCase() !== profile.name.trim().toLowerCase()) {
            issue('verify pilgrim and ID type');
            continue;
          }
          controls = live.idNumber;
        }
        stats.found++;
        const before = performance.now();
        const blank=this.empty(controls);
        const written = await this.write(controls, key, String(value));
        const rejected = written && adapter.hasError?.(controls[0]);
        const ok = written && !rejected;
        stats.timing.domWrites += performance.now() - before;
        // The native gender and ID menus already retry a failed selection internally.
        const menuRetry=!written&&controls[0].readOnly&&['gender','idType'].includes(key);
        if(blank&&!menuRetry)retry.push({i,key,anchor:name,proof:!!row.idType,ok});
        if (key === 'idType') proofReady = ok;
        if (ok) {
          stats.filled++;
          if(specialEntry&&key==='name'&&(row.age||!row.dob))ageChecks.push(i);
          stats.accepted.push({index:i,key});
        }
        else {
          issue(key + (rejected ? ' rejected by TTD' : ' needs review'));
          if (key === 'name' && name.value !== value) break;
        }
      }
    }
    for (const i of ageChecks) {
      const profile=profiles[i], age=String(profile.age ?? '');
      const current=()=>{
        const row=adapter.scan()[i];
        if(row?.name[0].value.trim().toLowerCase()!==profile.name.trim().toLowerCase())return;
        return row.age?.[0];
      };
      let el=current();
      if(!el&&!rows[i]?.age)continue;
      const issue=reason=>stats.missingFields.push('P'+(i+1)+' age '+reason);
      if(!/^\d{1,3}$/.test(age)||Number(age)>125){issue('not saved');continue;}
      for(let n=0;n<8&&(!el||el.disabled||el.readOnly)&&el?.value!==age;n++){
        await new Promise(resolve=>setTimeout(resolve,40));
        el=current();
      }
      if(!el){issue('unavailable');continue;}
      stats.found++;
      const before=performance.now();
      for(let attempt=0;attempt<2&&el&&!el.value&&!el.disabled&&!el.readOnly;attempt++){
        await this.write([el],'age',age);
        await new Promise(resolve=>setTimeout(resolve,65));
        el=current();
      }
      stats.timing.domWrites+=performance.now()-before;
      if(el?.value===age&&!adapter.hasError?.(el)){
        stats.filled++;
        stats.accepted.push({index:i,key:'age'});
      }else issue('needs review');
    }
    // Re-scan after dependent fields settle. Never overwrite an existing answer.
    await new Promise(resolve=>setTimeout(resolve,160));
    let retried=0, liveRows=adapter.scan();
    for(const {i,key,anchor,proof,ok} of retry){
      if(location.href!==source||document.visibilityState==='hidden')break;
      const profile=profiles[i];
      const row=liveRows[i], nodes=row?.[key];
      if(!nodes||!this.empty(nodes)||nodes[0].matches(':disabled,[aria-disabled=true]'))continue;
      if(key==='name'){
        if(row.name[0]!==anchor)continue;
      }else if(row.name[0].value.trim().toLowerCase()!==profile.name.trim().toLowerCase())continue;
      if(key==='idNumber'&&(proof||row.idType)&&(!row.idType||
          !this.proofMatches(row.idType,profile.idType||'Aadhaar')||adapter.hasError?.(row.idType[0])))continue;
      const before=performance.now();
      const value=profile[key]||(key==='idType'?'Aadhaar':'');
      const written=await this.write(nodes,key,String(value));
      stats.timing.domWrites+=performance.now()-before;
      retried++;
      liveRows=adapter.scan();
      if(!ok&&written&&!adapter.hasError?.(nodes[0])){
        const prefix='P'+(i+1)+' '+key+' ';
        stats.missingFields=stats.missingFields.filter(message=>!message.startsWith(prefix));
        stats.filled++;
        stats.accepted.push({index:i,key});
      }
    }
    stats.retried=retried;
    if(retried)await new Promise(resolve=>setTimeout(resolve,160));
    stats.duration = performance.now() - start;
    stats.timing.scan = stats.duration - stats.timing.domWrites;
    stats.missingCount = stats.missingFields.length;
    return stats;
  },

  empty(nodes){
    const el=nodes[0];
    if(el.type==='radio')return !nodes.some(node=>node.checked);
    if(el.tagName==='SELECT')return !el.value;
    return !(el.value??el.textContent??'').trim();
  },

  proofMatches(nodes,type) {
    const el = nodes[0];
    const matches = text => this.normalize('idType',text) === this.normalize('idType',type);
    if (el.type === 'radio') return nodes.some(n => n.checked &&
      (matches(n.value) || Array.from(n.labels || []).some(l => matches(l.textContent))));
    if (el.tagName === 'SELECT') return matches(el.selectedOptions[0]?.text) || matches(el.value);
    return matches(el.value || el.textContent);
  },

  async write(controls, key, value) {
    const el = controls[0];
    const match = text => this.normalize(key, text) === this.normalize(key, value);
    const locked = node => node.matches(':disabled,[aria-disabled="true"]');
    if (el.type === 'radio') {
      const choice = controls.find(node => match(node.value) ||
        Array.from(node.labels || []).some(label => match(label.textContent)));
      if (!choice || locked(choice)) return false;
      if (!choice.checked) choice.click();
      return choice.checked;
    }
    if (locked(el)) return false;
    if (el.tagName === 'SELECT') {
      const options = Array.from(el.options).filter(opt => !locked(opt));
      const option = options.find(opt => match(opt.text)) || options.find(opt => match(opt.value));
      if (!option) return false;
      value = option.value;
    } else if (el.matches('[role="combobox"],[aria-haspopup="listbox"]') ||
               (el.readOnly && ['gender','idType','state','country','language'].includes(key))) {
      const selected = () => match(el.value) || match(el.textContent);
      if (selected()) return true;
      if (typeof TTDMenu !== 'undefined' && el.matches('input[readonly]') &&
          ['gender','idType','country','state','language'].includes(key) &&
          location.hostname === 'ttdevasthanams.ap.gov.in') {
        if (await TTDMenu.select(el,key,match)) return true;
        // Allow one retry for blank pilgrim menus after a delayed render.
        if (!['idType','gender'].includes(key) || !el.isConnected || locked(el)) return false;
        await new Promise(resolve => setTimeout(resolve,150));
        if (selected()) return true;
        return !el.value && el.isConnected && !locked(el) && TTDMenu.select(el,key,match);
      }
      const options = () => Array.from(document.querySelectorAll(
        '[role="option"],mat-option,li[class*="listItem" i],[role="listbox"] li,[class*="__option"]'
      )).filter(node => node.getClientRects().length && !locked(node) && !node.closest('a,button,nav'));
      const previous = new Set(options());
      el.click();
      for (let attempt = 0; attempt < 12; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 40));
        const list = document.getElementById(el.getAttribute('aria-controls'));
        const option = options().find(node => (list ? list.contains(node) : !previous.has(node)) &&
          match(node.getAttribute('aria-label') || node.textContent));
        if (!option) continue;
        option.click();
        await new Promise(resolve => setTimeout(resolve, 40));
        el.blur();
        return selected();
      }
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: false }));
      el.blur();
      return false;
    } else {
      if (key === 'dob' && el.type !== 'date') {
        if (!/dd[/-]mm[/-]yyyy/i.test(el.placeholder)) return false;
        value = value.split('-').reverse().join(el.placeholder.includes('/') ? '/' : '-');
      }
      if (el.readOnly || el.value) return el.value === value;
    }
    if (el.maxLength > 0 && value.length > el.maxLength) return false;
    const setter = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value')?.set;
    if (!setter) return false;
    el.focus();
    if(key==='age' && TTDAdapter.isSpecialEntry() && el.tagName==='INPUT' && /^\d{1,3}$/.test(value)){
      let prefix='';
      for(const digit of value){
        if(!el.isConnected||el.value!==prefix||locked(el)||el.readOnly)return false;
        const inserted=document.activeElement===el && document.queryCommandSupported?.('insertText') &&
          document.execCommand('insertText',false,digit);
        if(!inserted && el.value===prefix){
          const init={data:digit,inputType:'insertText',bubbles:true};
          if(!el.dispatchEvent(new InputEvent('beforeinput',{...init,cancelable:true})))break;
          setter.call(el,prefix+digit);
          el.dispatchEvent(new InputEvent('input',init));
        }
        prefix+=digit;
      }
      el.dispatchEvent(new Event('change',{bubbles:true}));
      el.blur();
      await new Promise(resolve=>setTimeout(resolve,40));
      return el.isConnected&&el.value===value&&el.validity.valid;
    }
    // Prefer the browser editing command so inputs receive a native edit and undo history.
    if (el.matches('input[type=text],input:not([type]),input[type=tel],input[type=email],textarea') &&
        document.activeElement === el && !el.value && document.queryCommandSupported?.('insertText')) {
      const inserted = document.execCommand('insertText', false, value);
      if (inserted || el.value) {
        el.blur();
        await new Promise(resolve => setTimeout(resolve, 40));
        return el.isConnected && el.value === value && el.validity.valid;
      }
    }
    // Some TTD telephone-style inputs validate one digit at a time.
    if (el.type === 'tel' && /^[0-9]+$/.test(value)) {
      let prefix = '';
      for (const digit of value) {
        if (!el.isConnected || el.value !== prefix) break;
        const init = {data:digit, inputType:'insertText', bubbles:true};
        if (!el.dispatchEvent(new InputEvent('beforeinput', {...init,cancelable:true}))) break;
        prefix += digit;
        setter.call(el,prefix);
        el.dispatchEvent(new InputEvent('input',init));
      }
    } else {
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    await new Promise(resolve => setTimeout(resolve, 25));
    return el.isConnected && el.value === value && el.validity.valid;
  }
};
