// Identify the visible details step independently of service routes and SPA navigation.
const TTDAdapter = (() => {
  const aliases = {
    name: ['name', 'fullName', 'nameAsPerIdProof', 'nameAsPerPhotoIdProof', 'nameOfPilgrim'],
    gender: ['gender', 'sex'],
    age: ['age', 'ageInYears', 'ageYears'],
    dob: ['dob', 'dateOfBirth', 'birthDate'],
    idType: ['idType', 'idProof', 'photoId', 'photoIdProof', 'photoIdType', 'idProofType', 'photoIdProofType', 'proofType'],
    idNumber: ['idNumber', 'idNo', 'proofNumber', 'proofNo', 'idProofNumber', 'idProofNo',
      'photoIdNumber', 'photoIdNo', 'photoIdProofNumber', 'photoIdProofNo'],
    mobile: ['mobile', 'mobileNumber', 'mobileNo', 'phone', 'phoneNumber', 'contactNumber'],
    gothram: ['gothram','gotram','gothra','gotra','familyGothram','familyGotram','gothramName','gotramName'],
    email: ['email', 'emailId', 'emailAddress'],
    address: ['address'], address2: ['secondaddressline'],
    city: ['city', 'town', 'cityTown'],
    state: ['state', 'stateName'],
    country: ['country', 'countryName'],
    pincode: ['pincode', 'postalCode', 'zip', 'zipCode']
  };
  // Check the current SPA route on each fill. SPAT also needs age entry after the dropdowns.
  const isSpecialEntry = () => /^\/(?:special-entry-darshan|special-entry|sed|spat)(?:\/|$)/i.test(location.pathname);
  const specialAgeLabels = new Set(['ageinyrs','ageyrs','ageasondate','ageasondateofdarshan','ageasondarshandate']);
  const personal = ['name', 'gender', 'dob', 'age', 'idType', 'idNumber'];
  const contacts = Object.keys(aliases).filter(key => !personal.includes(key));
  const lookup = new Map(Object.entries(aliases).flatMap(([key, names]) =>
    names.map(name => [name.toLowerCase(), key])));
  const selector = 'input,select,textarea,[role="combobox"],[aria-haspopup="listbox"]';

  function identify(el) {
    const labels = [el.name, el.id, el.getAttribute("label"), el.getAttribute('formcontrolname'), el.getAttribute('aria-label'),
      el.placeholder, ...Array.from(el.labels || [], label => {
        const copy = label.cloneNode(true);
        copy.querySelectorAll(selector).forEach(node => node.remove());
        return copy.textContent;
      })];
    for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/)) {
      if (id) labels.push(document.getElementById(id)?.textContent);
    }
    // Some TTD labels are plain text siblings without a "for" association.
    let parent = el.parentElement;
    for (let i = 0; i < 3 && parent && parent.querySelectorAll(selector).length === 1; i++) {
      for (const child of parent.children) {
        if (!child.contains(el) && child.matches('label,span,div,p,small')) labels.push(child.textContent);
      }
      parent = parent.parentElement;
    }
    if (labels.some(s => /captcha|password|otp|one.time.code|cvv|cardholder|login|payment/i.test(s))) return;
    for (const label of labels) {
      if (!label) continue;
      if (/^address[ _-]*(line[ _-]*)?2$/i.test(label)) return 'address2';
      if (/^address[ _-]*(line[ _-]*)?[3-9]$/i.test(label)) return;
      if (/address[ _-]*line[ _-]*1$/i.test(label)) return 'address';
      const token = label.toLowerCase().replace(/[^a-z]/g, '')
        .replace(/^(enter|select|pleaseenter|pleaseselect)/, '')
        .replace(/^(primary|lead|main)?(pilgrims?|devotees?|passengers?|visitors?|applicant|guest|donor|sevak)(details|list|info)?/, '');
      if (specialAgeLabels.has(token) && isSpecialEntry()) return 'age';
      const key = lookup.get(token);
      if (key) return key;
    }
  }

  function scan() {
    if (/(?:^|\/)(?:login|userlogin|payment|checkout|hundi|donation|usses|profile|register)(?:\/|$)/i.test(location.pathname + '/' + location.hash.slice(1).split('?')[0])) return [];
    const fields = [];
    for (const el of document.querySelectorAll(selector)) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible' ||
          el.closest('[hidden],[inert],[aria-hidden="true"],nav,footer,[role="listbox"]') ||
          el.matches('[autocomplete="one-time-code"],[autocomplete^="cc-"],a,button[type="submit"],button:not([type])') ||
          (el.tagName === 'INPUT' && !['text','number','tel','email','radio','date'].includes(el.type)) ||
          (!el.matches('input,select,textarea') && el.querySelector('input,select,textarea'))) continue;
      const key = identify(el);
      if (!key || (el.type === 'date' && key !== 'dob') ||
          (el.type === 'radio' && !['gender','idType'].includes(key))) continue;
      fields.push({ key, el });
    }

    if (location.pathname === '/sapthagiri/pilgrim-details') {
      const language = document.querySelector('input[name="language"][readonly]');
      if (language?.getClientRects().length) fields.push({key:'language',el:language});
    }
    const names = fields.filter(f => f.key === 'name');
    const rows = [];
    for (const [i, anchor] of names.entries()) {
      // Grow a row only while it contains a single name. Keep locked rows in order.
      let root = anchor.el;
      while (root.parentElement && root !== anchor.el.form && !names.some(n => n !== anchor && root.parentElement.contains(n.el))) {
        root = root.parentElement;
      }
      let group = fields.filter(f => root.contains(f.el) && (f.el.form || f.el.closest('form')) === anchor.el.form);
      if (names.length > 1 && !group.some(f => f !== anchor && personal.includes(f.key))) {
        // Flat, repeated name-first layouts without row wrappers.
        const next = names[i + 1];
        group = fields.slice(fields.indexOf(anchor), next ? fields.indexOf(next) : undefined)
          .filter(f => f.el.form === anchor.el.form);
      }
      const row = {};
      for (const key of [...Object.keys(aliases),'language']) {
        const matches = group.filter(f => f.key === key).map(f => f.el);
        if (matches.length === 1 || (matches.length && matches.every(el => el.type === 'radio'))) {
          row[key] = matches;
        }
      }
      const identity = row.idNumber || row.idType || (row.gender && (row.age || row.dob));
      rows.push(identity ? row : null);
    }
    if (!rows.some(Boolean)) return [];
    if (rows[0]) {
      for (const key of contacts) {
        const matches = fields.filter(f => f.key === key);
        if (matches.length === 1 && matches[0].el.form === rows[0].name[0].form) {
          for (const row of rows) if (row) delete row[key];
          rows[0][key] = [matches[0].el];
        }
      }
    }
    return rows;
  }
  // TTD can reject a value using an inline message without setting aria-invalid.
  function hasError(el) {
    if (el.validity?.valid === false || el.getAttribute('aria-invalid') === 'true') return true;
    let box = el.parentElement;
    for (let i = 0; i < 4 && box && box.querySelectorAll('input,select,textarea').length === 1; i++, box = box.parentElement) {
      if (/\b(?:please (?:enter|select|provide)|invalid|not valid|is required|must be|already used)\b/i.test(box.innerText || '')) return true;
    }
    return false;
  }
  return { hasError, isSpecialEntry, name: 'TTD', scan, isFormPresent: () => scan().length > 0 };
})();
