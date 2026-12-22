function validAadhaar(value) {
  const digits=String(value??'').replace(/[ -]/g,'');
  if(!/^[2-9][0-9]{11}$/.test(digits))return false;
  // Verhoeff verification includes the check digit at position zero.
  const product=['0123456789','1234067895','2340178956','3401289567','4012395678',
    '5987604321','6598710432','7659821043','8765932104','9876543210'];
  const perm=['0123456789','1576283094','5803796142','8916043527',
    '9453126870','4286573901','2793806415','7046913258'];
  let state=0;
  for(let i=0;i<digits.length;i++){
    const digit=digits[digits.length-1-i];
    state=Number(product[state][perm[i%8][digit]]);
  }
  return state===0;
}
