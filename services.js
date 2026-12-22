// Dashboard card text, notice prefix, and published opening in IST (dashboard, 20 Dec 2026).
const Services = [
  ['Seva Electronic Dip', /^Srivari Arjitha Sevas Electronic DIP/i, '2026-12-19T10:00'],
  ['Arjitha Sevas', /^Srivari Arjitha Seva tickets quota/i, '2026-12-22T10:00'],
  ['Online Sevas (Virtual Participation)', /^(The )?Online Seva \(Virtual/i, '2026-12-22T15:00'],
  ['Angapradakshinam', /^Tirumala Angapradakshinam tokens/i, '2026-12-23T10:00'],
  ['Differently Abled/Sr.Citizen Darshan', /^Senior Citizens? *\/ *Physically/i, '2026-12-23T15:00'],
  ['Special Entry Darshan', /^Special Entry Darshan .*300/i, '2026-12-24T10:00'],
  ['Accommodation', /^Tirumala and Tirupati Accommodation/i, '2026-12-24T15:00'],
  ['Special Entry Darshan (Ammavari Temple)', /^Sri Padmavathi Ammavari Temple.*Special Entry Darshan/i, '2026-12-24T10:00'],
  ['Sri Srinivasa Divyanugraha Homam', /^Sri Srinivasa Divyanugraha .*Homam/i, '2026-12-25T10:00'],
  ['Sri PAT Virtual Seva (Online Participation)'],
  ['Sapthagiri Magazine'],
  ['Angapradakshinam (for Locals)'],
  ['Swamyvari (e-hundi)'],
  ['SV Pranadana Trust Donations - USSES (Udayasthamana Seva)'],
  ['Ammavari (e-hundi)'],
  ['Donor/USSES Privileges'],
  ['Kalyanavedika'],
  ['Panchagavya Products'],
  ['Kalyanamandapam'],
  ['TTD Temples', /^TTD - Local Temples Seva Quota/i, '2026-12-25T10:00'],
  ['Srivari Temple(Virtual), Tirumala'],
  ['Sri Padmavathi Ammavari Temple(Virtual), Tiruchanoor'],
  ['SRIVANI and Other Trust Donations', /^(?:Sri\s*Vani|Srivani).*darshan/i, '2026-12-23T11:00'],
  ['Diaries/Calendars/Panchangam'],
  ['Lease and Rental Payments'],
  ['Demand Collection Balance']
];
const dashboardUrl = 'https://ttdevasthanams.ap.gov.in/home/dashboard';
const directoryUrl = 'https://ttdevasthanams.ap.gov.in/home/more-services';
function serviceUrl(i) {
  return (i >= 20 ? directoryUrl : dashboardUrl) + '#ticketassist-' + i;
}
function readNotice(text) {
  const i = Services.findIndex(([, pattern]) => pattern?.test(text));
  if (i < 0 || /cancelled|postponed|closed|results/i.test(text)) return;
  const m = text.match(/(?:available|released).*?(?:on|w\.e\.f[.,]?|from)\s*(\d{1,2})[.-](\d{1,2})[.-](\d{4})(?:,|\s+at)?\s+(\d{1,2})[:.](\d{2})\s*(AM|PM)/i);
  if (!m || +m[4] > 12 || +m[4] < 1 || +m[5] > 59) return;
  const hour = +m[4] % 12 + (/pm/i.test(m[6]) ? 12 : 0);
  const date = new Date(Date.UTC(+m[3], +m[2]-1, +m[1], hour, +m[5]));
  if (date.getUTCDate() !== +m[1] || date.getUTCMonth() !== +m[2]-1) return;
  return [i, date.getTime() - 330 * 60000];
}
// Recurring estimates inferred from TTD's January and March 2027 quota notices.
// Only use regular releases. A donation service itself has no opening time.
const monthlyDefaults = {
  0:[19,'10:00'], 1:[22,'10:00'], 2:[22,'15:00'], 3:[23,'10:00'],
  4:[23,'15:00'], 5:[24,'10:00'], 6:[24,'15:00'], 22:[23,'11:00']
};
const istOffset=330*60000;
function serviceTitle(i){
  return Number(i)===22?'SRIVANI Trust Darshan · Trust donations':Services[i][0];
}
function monthlyRule(data,i){
  const source=i===20?2:i;
  return data.monthly?.[source]??monthlyDefaults[source];
}
function nextMonthly(rule,now,last){
  if(!Array.isArray(rule))return null;
  const [day,clock]=rule;
  if(!Number.isInteger(day)||day<1||day>31||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))return null;
  const [hour,minute]=clock.split(':').map(Number);
  const local=new Date(now+istOffset);
  const y=local.getUTCFullYear(), m=local.getUTCMonth();
  const start=Date.UTC(y,m,1)-istOffset;
  // A quota released earlier than usual has already used this month's slot.
  for(let offset=last>=start&&last<=now?1:0;offset<=3;offset++){
    const candidate=Date.UTC(y,m+offset,day,hour,minute);
    if(new Date(candidate).getUTCDate()!==day)continue;
    if(candidate-istOffset>now)return candidate-istOffset;
  }
  return null;
}
function releaseSchedule(data,now=Date.now()){
  return Services.map((_,i)=>{
    const source=i===20?2:i;
    const manual=data.manual?.[i];
    const bundled=Date.parse(Services[source][2]+'+05:30')||0;
    const notice=data.notices?.[source]||0;
    const published=notice>now?notice:Math.max(notice,bundled);
    if(manual>now)return {time:manual,label:'Manual'};
    if(published>now)return {time:published,label:'TTD notice'};
    const time=nextMonthly(monthlyRule(data,i),now,Math.max(manual||0,published));
    return {time,label:'Monthly estimate'};
  });
}
function openings(data,now=Date.now()){
  return releaseSchedule(data,now).map(entry=>entry.time);
}
function ist(time) {
  return new Date(time).toLocaleString('en-IN', { timeZone:'Asia/Kolkata', day:'numeric', month:'short',
    year:'numeric', hour:'numeric', minute:'2-digit' }) + ' IST';
}
