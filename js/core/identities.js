export function createUid(prefix='id') {
  if (!/^[a-z][a-z0-9_]*$/i.test(prefix)) throw new TypeError('Prefijo inválido');
  const cryptoApi=globalThis.crypto;
  if (!cryptoApi?.getRandomValues) throw new Error('Se necesita un navegador con generación criptográfica segura de identificadores.');
  const bytes=new Uint8Array(16); cryptoApi.getRandomValues(bytes);
  return prefix+'_'+Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
}
export function normalizeName(value) {
  return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
export function distinct(values) { return new Set(values).size===values.length; }
