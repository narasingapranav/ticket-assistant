// Shared between the console and TTD's isolated content script.
const BookingMode = (() => {
  function clock(seconds){
    if(!Number.isFinite(seconds))return 'Waiting';
    const n=Math.max(0,Math.ceil(seconds));
    return (n>=86400?Math.floor(n/86400)+'d ':'')+
      [Math.floor(n/3600)%24,Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
  }
  function threshold(previous,remaining){
    if(previous==null||remaining<=0)return;
    return [5,10,30,60].find(n=>previous>n&&remaining<=n);
  }
  function login(text){
    if(/\b(?:get otp|enter otp|verify otp|session expired|log\s*in|sign in)\b/i.test(text))return 'Sign in required';
    if(/\b(?:log\s*out|sign out|my profile|my bookings)\b/i.test(text))return 'Signed-in controls visible';
    return 'Check sign-in on TTD';
  }
  function applyContact(profiles,family,source){
    if(!profiles.length)return;
    const first=profiles[0];
    for(const field of ['mobile','email','address','address2','city','state','country','pincode']){
      const value=family?.contact?.[field]||source?.[field]||first[field]||'';
      if(family)for(const p of profiles)p[field]=value;
      else first[field]=value;
    }
    if(family?.gothram)for(const p of profiles)p.gothram=family.gothram;
  }
  function issues(profiles,locked=false){
    const result=[],seen=new Set();
    if(!profiles.length)return ['Select pilgrims in TicketAssist first.'];
    if(locked)result.push('Unlock photo IDs in Settings.');
    profiles.forEach((p,i)=>{
      const missing=[];
      if(!p.name?.trim())missing.push('name');
      if(!['Male','Female','Transgender','Other'].includes(p.gender))missing.push('gender');
      if(!/^\d{1,3}$/.test(p.age)||Number(p.age)>125)missing.push('age');
      if(!locked){
        if(!p.idType||!p.idNumber?.trim())missing.push((p.idType||'ID')+' number');
        else if(p.idType==='Aadhaar'&&!validAadhaar(p.idNumber))missing.push('invalid Aadhaar checksum');
        else if(p.idType==='PAN'&&!/^[A-Z]{5}\d{4}[A-Z]$/i.test(p.idNumber))missing.push('invalid PAN');
        else if(seen.has(p.idNumber))missing.push('duplicate ID');
        else seen.add(p.idNumber);
      }
      if(missing.length)result.push('P'+(i+1)+' · '+missing.join(', '));
    });
    if(!/^\d{10}$/.test(profiles[0].mobile))result.push('Enter a 10-digit shared mobile number.');
    const {email,pincode}=profiles[0];
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))result.push('Check shared email.');
    if(pincode&&!/^\d{6}$/.test(pincode))result.push('Check shared PIN code.');
    return result;
  }
  function advice(profiles){
    return profiles.length&&!profiles[0].gothram?.trim()?'Gothram missing. Add it in Edit family if the service asks for it.':'';
  }
  function matchesService(index,path,heading){
    const prefix=path.split('/')[1]?.toLowerCase();
    const known={0:['seva-edip','seva-electronic-dip'],1:['arjitha-seva'],2:['online-seva','virtual-seva'],
      3:['apd','angapradakshinam','anga-pradakshinam'],4:['senior-citizen','differently-abled'],
      5:['special-entry-darshan','special-entry','sed'],6:['accommodation'],7:['pat-sed'],
      8:['homam'],10:['sapthagiri'],20:['online-seva','virtual-seva']};
    if(index===5&&/ammavari|tiruchanoor/i.test(heading))return false;
    if(index===3&&/locals/i.test(heading))return false;
    if(known[index]?.includes(prefix))return true;
    return !!Services[index]&&heading.split('\n').some(line=>line.trim().toLowerCase()===Services[index][0].toLowerCase());
  }
  function safeForm(state,count){
    return state.visible&&!state.queued&&state.login!=='Sign in required'&&state.blank&&
      count>0&&state.count===count&&state.details;
  }
  return {clock,threshold,login,applyContact,issues,advice,safeForm,matchesService};
})();
