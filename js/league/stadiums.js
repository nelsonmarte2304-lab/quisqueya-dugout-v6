const liceyGuide={
  label:'Guía de medios de Tigres del Licey 2019–20',
  url:'https://www.licey.com/wp-content/uploads/2019/12/Guia-Medios-2019-2020.pdf',
};
const aguilas={
  label:'Águilas Cibaeñas · ficha del Estadio Cibao, 2022',
  url:'https://aguilas.com.do/aguilas-cibaenas-anuncian-remodelacion-terreno-del-estadio-cibao/',
};
const gigantes={
  label:'Gigantes del Cibao · boletín de prensa n.º 16 de 2014, reproducido por Agenda Deportiva',
  url:'https://agendadeportivapp.blogspot.com/2014/11/boletin-de-prensa-16-gigantes-del-cibao_70.html',
};
const toros={
  label:'Toros del Este · ficha del Estadio Francisco A. Micheli',
  url:'https://torosdeleste.com/template/pc/default/member/noticias/noticias/estadio-francisco-micheli.html',
};

const quisqueya=Object.freeze({
  id:'quisqueya',name:'Estadio Quisqueya Juan Marichal',capacity:13186,
  capacitySources:[{
    label:'LIDOM · asientos para eventos deportivos, 2024',
    url:'https://lidom.com/lidom/a-69-anos-de-una-nueva-era-para-el-beisbol-dominicano-52339.html',
  }],
  dimensions:{leftField:335,centerField:411,rightField:335},
  backstopDistanceFt:56,
  dimensionsSource:liceyGuide,
  parkFactors:Object.freeze({label:'Balanceado (Quisqueya)',hrFactor:1.00,hitsFactor:1.00,fenceAdjustmentDelta:0,exitVelocityDelta:0,fieldingDelta:0,backstopDistanceFt:56,backstopAdvanceDelta:0.06}),
});
const homeStadiums=new Map([
  ['team_licey',quisqueya],
  ['team_escogido',quisqueya],
  ['team_aguilas',Object.freeze({
    id:'cibao',name:'Estadio Cibao',capacity:18077,
    capacitySources:[{
      label:'Águilas Cibaeñas · boletín de prensa 2023–24',
      url:'https://aguilas.com.do/wp-content/uploads/2023/10/Boletin-de-Prensa-No.6-Aguilas-Cibaenas.pdf',
    }],
    dimensions:{leftField:335,centerField:385,rightField:335},backstopDistanceFt:52,dimensionsSource:aguilas,
    parkFactors:Object.freeze({label:'Favorable al bateo / HR',hrFactor:1.12,hitsFactor:1.05,fenceAdjustmentDelta:-8,exitVelocityDelta:1.2,fieldingDelta:-0.01,backstopDistanceFt:52,backstopAdvanceDelta:0.03}),
  })],
  ['team_estrellas',Object.freeze({
    id:'tetelo-vargas',name:'Estadio Tetelo Vargas',capacity:6687,
    capacityUnit:'asientos',capacityQualifier:'estimación por suma de las cifras publicadas',
    capacitySources:[
      {
        value:5623,unit:'asientos',label:'Cámara de Diputados · acta del 4 de marzo de 2025, p. 50',
        url:'https://camaradediputados.gob.do/download/1813/2025-primera-legislatura-ordinaria/27166/acta-02-del-martes-04-de-marzo-de-2025.pdf',
      },
      {
        value:1064,unit:'asientos añadidos en 2024',label:'Noticias SIN · presentación de las Estrellas Orientales',
        url:'https://noticiassin.com/feris-asegura-estrellas-orientales-redoblaran-esfuerzos/',
      },
    ],
    dimensions:{leftField:335,centerField:385,rightField:335},backstopDistanceFt:38,dimensionsSource:liceyGuide,
    parkFactors:Object.freeze({label:'Favorable a pitcheo y defensa',hrFactor:0.90,hitsFactor:0.97,fenceAdjustmentDelta:6,exitVelocityDelta:-0.7,fieldingDelta:0.012,backstopDistanceFt:38,backstopAdvanceDelta:-0.09}),
  })],
  ['team_gigantes',Object.freeze({
    id:'julian-javier',name:'Estadio Julián Javier',capacity:12000,
    capacityUnit:'asientos',capacityQualifier:'referencia de 2019–20',
    capacitySources:[liceyGuide],
    dimensions:{leftField:335,centerField:385,rightField:330},backstopDistanceFt:44,dimensionsSource:gigantes,
    parkFactors:Object.freeze({label:'Tendencia ofensiva (jardín derecho corto)',hrFactor:1.08,hitsFactor:1.03,fenceAdjustmentDelta:-5,exitVelocityDelta:0.8,fieldingDelta:-0.005,backstopDistanceFt:44,backstopAdvanceDelta:-0.04}),
  })],
  ['team_toros',Object.freeze({
    id:'francisco-micheli',name:'Estadio Francisco A. Micheli',capacity:8838,capacitySources:[toros],
    dimensions:{leftField:330,centerField:390,rightField:330},backstopDistanceFt:48,dimensionsSource:toros,
    parkFactors:Object.freeze({label:'Terreno amplio (favorece dobles/triples)',hrFactor:0.95,hitsFactor:1.04,fenceAdjustmentDelta:3,exitVelocityDelta:0.4,fieldingDelta:-0.008,backstopDistanceFt:48,backstopAdvanceDelta:0.00}),
  })],
]);

const stadiumsById=new Map([...homeStadiums.values()].map(stadium=>[stadium.id,stadium]));

export function stadiumById(id){
  return stadiumsById.get(id)??null;
}

export function stadiumForTeam(uid){
  return homeStadiums.get(uid)??null;
}

export function stadiumForGame(game){
  return stadiumForTeam(game?.homeTeamUid);
}

export function parkFactorsForTeam(uid){
  return stadiumForTeam(uid)?.parkFactors??quisqueya.parkFactors;
}

export function parkFactorsForGame(game){
  const st=stadiumForGame(game)??quisqueya;
  return {stadiumId:st.id,stadiumName:st.name,...st.parkFactors};
}
