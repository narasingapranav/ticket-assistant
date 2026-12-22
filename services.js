// The service names and positions match TTD dashboard shortcuts.
const Services = [
  ['Seva Electronic Dip'],
  ['Arjitha Sevas'],
  ['Online Sevas (Virtual Participation)'],
  ['Angapradakshinam'],
  ['Differently Abled/Sr.Citizen Darshan'],
  ['Special Entry Darshan'],
  ['Accommodation'],
  ['Special Entry Darshan (Ammavari Temple)'],
  ['Sri Srinivasa Divyanugraha Homam'],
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
  ['TTD Temples'],
  ['Srivari Temple(Virtual), Tirumala'],
  ['Sri Padmavathi Ammavari Temple(Virtual), Tiruchanoor'],
  ['SRIVANI and Other Trust Donations'],
  ['Diaries/Calendars/Panchangam'],
  ['Lease and Rental Payments'],
  ['Demand Collection Balance']
];
const dashboardUrl = 'https://ttdevasthanams.ap.gov.in/home/dashboard';
const directoryUrl = 'https://ttdevasthanams.ap.gov.in/home/more-services';
function serviceUrl(i) {
  return (i >= 20 ? directoryUrl : dashboardUrl) + '#ticketassist-' + i;
}
// Monthly release calendar in IST. Index 22 refers to SRIVANI darshan.
const monthlyDefaults = {
  0:[19,'10:00'], 1:[22,'10:00'], 2:[22,'15:00'], 3:[23,'10:00'],
  4:[23,'15:00'], 5:[24,'10:00'], 6:[24,'15:00'], 7:[24,'10:00'],
  8:[25,'10:00'], 19:[25,'10:00'], 22:[23,'11:00']
};
const istOffset=330*60000;
function serviceTitle(i){
  return Number(i)===22?'SRIVANI Trust Darshan · Trust donations':Services[i][0];
}
function monthlyRule(data,i){
  const source=i===20?2:i;
  return data.monthly?.[source]??monthlyDefaults[source];
}
function nextMonthly(rule,now){
  if(!Array.isArray(rule))return null;
  const [day,clock]=rule;
  if(!Number.isInteger(day)||day<1||day>31||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))return null;
  const [hour,minute]=clock.split(':').map(Number);
  const local=new Date(now+istOffset);
  const y=local.getUTCFullYear(), m=local.getUTCMonth();
  for(let offset=0;offset<=3;offset++){
    const candidate=Date.UTC(y,m+offset,day,hour,minute);
    if(new Date(candidate).getUTCDate()!==day)continue;
    if(candidate-istOffset>now)return candidate-istOffset;
  }
  return null;
}
function releaseSchedule(data,now=Date.now()){
  return Services.map((_,i)=>{
    const rule=monthlyRule(data,i);
    const time=nextMonthly(rule,now);
    if(!time)return {time:null,label:'Check TTD for availability'};
    const [day,clock]=rule;
    const suffix=day>=11&&day<=13?'th':({1:'st',2:'nd',3:'rd'}[day%10]||'th');
    const [hour,minutes]=clock.split(':').map(Number);
    const timeText=(hour%12||12)+(minutes?':'+String(minutes).padStart(2,'0'):'')+(hour<12?' AM':' PM');
    return {time,label:day+suffix+' of every month · '+timeText+' IST'};
  });
}
function openings(data,now=Date.now()){
  return releaseSchedule(data,now).map(entry=>entry.time);
}
