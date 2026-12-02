const storageKey='quisqueya.team-logos.v1';
const imageTypes=['image/png','image/jpeg','image/webp'];
const logoUrl=/^(?:data:image\/(webp|png);base64,[A-Za-z0-9+/]+={0,2}|\.\/assets\/logos\/[a-z0-9_.-]+\.(png|jpg|jpeg|webp))$/;

const DEFAULT_TEAM_LOGOS=Object.freeze({
  team_aguilas:'./assets/logos/team_aguilas.png',
  team_escogido:'./assets/logos/team_escogido.png',
  team_estrellas:'./assets/logos/team_estrellas.png',
  team_gigantes:'./assets/logos/team_gigantes.png',
  team_licey:'./assets/logos/team_licey.jpg',
  team_toros:'./assets/logos/team_toros.png',
  lidom_logo:'./assets/logos/lidom_logo.jpg'
});

const TEAM_CRESTS={
  team_licey:{id:'licey',short:'LIC'},
  team_aguilas:{id:'aguilas',short:'AC'},
  team_escogido:{id:'escogido',short:'ESC'},
  team_estrellas:{id:'estrellas',short:'EO'},
  team_gigantes:{id:'gigantes',short:'GIG'},
  team_toros:{id:'toros',short:'TOR'}
};

function readStoredTeamLogos(){
  try{
    const data=JSON.parse(globalThis.window?.localStorage.getItem(storageKey)??'{}');
    return Object.fromEntries(Object.entries(data).filter(([key,value])=>
      /^(team_[a-z]+|lidom_logo)$/.test(key)&&typeof value==='string'&&logoUrl.test(value)));
  }catch{return {};}
}

export function readTeamLogos(){
  return {...DEFAULT_TEAM_LOGOS,...readStoredTeamLogos()};
}

export async function loadTeamLogo(file){
  if(!imageTypes.includes(file.type)||file.size>5*1024*1024)
    throw Error('Elige un logo PNG, JPG o WebP de hasta 5 MB.');
  const image=await createImageBitmap(file).catch(()=>{throw Error('No pudimos abrir la imagen.');});
  try{
    const scale=Math.min(1,256/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/webp',.88);
    if(!logoUrl.test(data))throw Error('No pudimos guardar ese logo.');
    return data;
  }finally{image.close();}
}

export function setTeamLogo(teamUid,data){
  const logos=readStoredTeamLogos();
  if(data===null)delete logos[teamUid];
  else logos[teamUid]=data;
  try{
    globalThis.window?.localStorage?.setItem(storageKey,JSON.stringify(logos));
  }catch{
    throw Error('Espacio de almacenamiento del navegador lleno. Elimina algún logo anterior antes de subir uno nuevo.');
  }
  return {...DEFAULT_TEAM_LOGOS,...logos};
}

export function teamLogo(logos,teamUid){
  const url=logos?.[teamUid];
  if(typeof url==='string'&&logoUrl.test(url))return `<img class="team-logo" src="${url}" alt="">`;
  const crest=TEAM_CRESTS[teamUid];
  return crest?`<span class="team-crest team-crest-${crest.id}" aria-hidden="true">${crest.short}</span>`:'';
}

export function lidomLogo(logos,{size='md'}={}){
  const url=logos?.lidom_logo;
  if(typeof url==='string'&&logoUrl.test(url)){
    return `<img class="lidom-logo lidom-logo-${size}" src="${url}" alt="LIDOM">`;
  }
  return `<span class="lidom-logo lidom-logo-svg lidom-logo-${size}" aria-hidden="true">
    <svg viewBox="0 0 48 48" role="img" focusable="false">
      <defs>
        <linearGradient id="lidomGoldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <path d="M24 3 L42 10 V24 C42 35 33 42.5 24 45 C15 42.5 6 35 6 24 V10 Z" fill="#0b1526" stroke="url(#lidomGoldGrad)" stroke-width="2.4"/>
      <polygon points="24,13 33,22 24,31 15,22" fill="none" stroke="#93c5fd" stroke-width="1.6"/>
      <text x="24" y="38.5" text-anchor="middle" fill="#fde047" font-family="system-ui, sans-serif" font-weight="800" font-size="8.5" letter-spacing="0.8">LIDOM</text>
    </svg>
  </span>`;
}

export function renderTeamLogoSettings(teams,logos,escape){
  return `<section class="card settings-card" aria-labelledby="lidom-logo-title">
    <h2 class="section-title" id="lidom-logo-title">Logo oficial de la LIDOM</h2>
    <p>Sube el escudo oficial de la Liga de Béisbol Profesional de la República Dominicana (PNG, JPG o WebP de hasta 5 MB) para mostrarlo en cabeceras, tabla de posiciones, Draft y marcador.</p>
    <div class="team-logo-setting lidom-logo-setting-box">
      <div>${lidomLogo(logos,{size:'lg'})}<strong>LIDOM · Liga Invernal</strong></div>
      <label class="field"><span>${logos?.lidom_logo?'Cambiar logo LIDOM':'Subir logo LIDOM'}</span>
        <input class="control" type="file" data-team-logo="lidom_logo" accept="image/png,image/jpeg,image/webp"
          aria-label="Logo oficial de la LIDOM"></label>
      ${logos?.lidom_logo?`<button type="button" class="button ghost" data-act="team-logo-remove" data-id="lidom_logo"
        aria-label="Restablecer logo de LIDOM">Restablecer</button>`:''}
    </div>
  </section>
  <section class="card settings-card" aria-labelledby="team-logo-title">
    <h2 class="section-title" id="team-logo-title">Logos de los equipos</h2>
    <p>Sube un PNG, JPG o WebP de hasta 5 MB por franquicia. Si no cargas uno propio, se muestra el escudo oficial de color del club.</p>
    <div class="team-logo-settings">${teams.map(({name,teamUid})=>`<div class="team-logo-setting">
      <div>${teamLogo(logos,teamUid)}<strong>${escape(name)}</strong></div>
      <label class="field"><span>${logos[teamUid]?'Cambiar logo':'Elegir logo'}</span>
        <input class="control" type="file" data-team-logo="${escape(teamUid)}" accept="image/png,image/jpeg,image/webp"
          aria-label="Logo de ${escape(name)}"></label>
      ${logos[teamUid]?`<button type="button" class="button ghost" data-act="team-logo-remove" data-id="${escape(teamUid)}"
        aria-label="Quitar logo de ${escape(name)}">Quitar logo</button>`:''}
    </div>`).join('')}</div>
  </section>`;
}
