import {officialAttributes} from './official-attributes-data.js';
import {preferredRatings} from './career-preferred-ratings.js';
import {officialOvr} from './official-ovr-data.js';

const profiles=Object.fromEntries(Object.entries(preferredRatings.profiles).map(([uid,profile])=>[
  uid,{...profile,ovr:officialOvr.byUid[uid],ratings:Object.fromEntries(Object.entries(officialAttributes.active[uid]).map(([code,value])=>[
    code,{value,source:'official',sample:{origin:'Archivo oficial de atributos',metric:'Valor aprobado de plantilla'}},
  ]))},
]));
const byTeam=Object.fromEntries([...Map.groupBy(Object.values(profiles),profile=>profile.teamId)].map(([id,rows])=>[id,{
  total:rows.length,ovr:Number((rows.reduce((total,profile)=>total+profile.ovr,0)/rows.length).toFixed(2)),
}]));
export const officialRosterRatings={labels:officialAttributes.labels,profiles,summary:{players:Object.keys(profiles).length,byTeam}};
