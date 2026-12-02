/** IndexedDB EXCLUSIVA del laboratorio: NO toca carreras guardadas de B1.1. */
import {assertValidMatch} from '../engine/match-engine.js';
import {aggregateLabSeason} from '../scoring/season-aggregator.js';
const NAME='QuisqueyaDugoutV6_B21_Laboratorio';
const CURRENT='lab-demo-current';
const get=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('Error IndexedDB'));});
const completed=tx=>new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Transacción cancelada'));tx.onerror=()=>{};});
export async function openLabStorage(){
  if(!globalThis.indexedDB)throw Error('IndexedDB no está disponible.');
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open(NAME,2);
    r.onupgradeneeded=()=>{
      if(!r.result.objectStoreNames.contains('matches'))r.result.createObjectStore('matches',{keyPath:'matchId'});
      if(!r.result.objectStoreNames.contains('finals'))r.result.createObjectStore('finals',{keyPath:'matchId'});
    };
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('No fue posible abrir el laboratorio.'));
    r.onblocked=()=>reject(Error('Otra pestaña bloquea la actualización del laboratorio. Cierra otras pestañas del juego.'));
  });
  return {
    async save(state){
      assertValidMatch(state);const tx=db.transaction('matches','readwrite');const done=completed(tx);
      // Guarda bajo su ID y además en el slot de última sesión para compatibilidad B2.1-B2.3.
      const entry={matchId:state.matchId,savedAt:new Date().toISOString(),state:structuredClone(state)};
      tx.objectStore('matches').put(entry);
      if(state.matchId!==CURRENT)tx.objectStore('matches').put({...entry,matchId:CURRENT});
      await done;return true;
    },
    async load(id){const tx=db.transaction('matches','readonly');const done=completed(tx);
      const row=await get(tx.objectStore('matches').get(id));await done;
      if(!row)return null;assertValidMatch(row.state);return structuredClone(row.state);
    },
    async remove(id){const tx=db.transaction('matches','readwrite');const done=completed(tx);tx.objectStore('matches').delete(id);await done;},
    async archiveFinal(state){
      assertValidMatch(state);
      if(state.status!=='FINISHED')throw Error('Solo se consolidan partidos finalizados.');
      const entry={matchId:state.matchId,eventsSignature:JSON.stringify(state.events),state:structuredClone(state),archivedAt:new Date().toISOString()};
      const tx=db.transaction('finals','readwrite'),store=tx.objectStore('finals'),done=completed(tx);
      const request=store.get(state.matchId);
      request.onsuccess=()=>{
        if(request.result){
          if(request.result.eventsSignature!==entry.eventsSignature){tx.abort();return;}
        }else store.add(entry);
      };
      await done.catch(e=>{throw Error('Partido ya consolidado con un resultado diferente, o transacción cancelada. '+e.message);});
      return true;
    },
    async getSeasonSummary(){
      const tx=db.transaction('finals','readonly'),done=completed(tx);
      const rows=await get(tx.objectStore('finals').getAll());await done;
      return aggregateLabSeason(rows.map(x=>x.state));
    },
    close(){db.close();}
  };
}
