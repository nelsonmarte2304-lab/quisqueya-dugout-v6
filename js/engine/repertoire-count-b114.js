const fastball=new Set(['FF','SI','FT','FC']);
const breaking=new Set(['SL','ST','CU','KC']);

export const pitchFamily=code=>fastball.has(code)?'fastball':breaking.has(code)?'breaking':'offspeed';

export function repertoireCountContext({balls,strikes}){
  if(balls===3)return 'threeBalls';
  if(strikes===2)return 'twoStrikes';
  return 'neutral';
}

const factors={
  threeBalls:{fastball:112,breaking:92,offspeed:94},
  twoStrikes:{fastball:94,breaking:112,offspeed:108},
};

export function repertoireCountWeights(pitches,count){
  const modifier=factors[repertoireCountContext(count)];
  return modifier?pitches.map(pitch=>pitch.count*modifier[pitchFamily(pitch.code)]):null;
}
