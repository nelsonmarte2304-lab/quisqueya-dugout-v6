export const careerStealStrategies=Object.freeze({
  conservative:Object.freeze({label:'Conservadora',attemptFactor:.65}),
  balanced:Object.freeze({label:'Equilibrada',attemptFactor:1}),
  aggressive:Object.freeze({label:'Agresiva',attemptFactor:1.35}),
});

export const isCareerStealStrategy=style=>typeof style==='string'&&Object.hasOwn(careerStealStrategies,style);
export const stealStyleForTeam=(strategy,teamUid)=>strategy?.teamUid===teamUid?strategy?.style:undefined;
