import {historicalAttributes} from './historical-attributes.js';

const byCode=new Map(historicalAttributes.map(field=>[field.code,field]));
const history=(...codes)=>codes.map(code=>{
  const field=byCode.get(code);
  const label=code==='POP'?'Pop Time · Tiempo de tiro a segunda':field.name;
  return [label,field.definition];
});

const offense=[
  ...history('CON','POW','DIS','VIS','CLT_BAT','VEL_RUN','ROB','AGR','INS'),
  ['Evitar ponches','Referencia complementaria de T-061. Se contrasta con Contacto antes de calibrar ambos campos.'],
];
const defense=history('FLD','RNG','ARM','ACC','REA');
const general=history('POT','CNS','DUR');
const doublePlay=['Doble matanza','Ejecución de dobles matanzas por oportunidades según el papel en la jugada.'];

export const positionAttributeGroups=[
  {label:'Lanzadores',positions:['P'],attributes:[
    ...history('VEL_PIT','CTL','MOV','K9','BB9','H9','HR9','CMP','STA','CLT_PIT'),...defense,...general,
  ]},
  {label:'Receptores',positions:['C'],attributes:[...offense,...defense,...history('BLK','POP'),...general,
    ['Recepción de lanzamientos','Strikes cantados en lanzamientos comparables en el borde de la zona, donde pueda medirse.'],
  ]},
  {label:'Primera base',positions:['1B'],attributes:[...offense,...defense,...general,
    ['Recepción de tiros','Tiros difíciles asegurados en primera por oportunidades comparables.'],
  ]},
  {label:'Segunda base y campocorto',positions:['2B','SS'],attributes:[...offense,...defense,...general,doublePlay]},
  {label:'Tercera base',positions:['3B'],attributes:[...offense,...defense,...general]},
  {label:'Jardineros',positions:['LF','CF','RF','OF'],attributes:[...offense,...defense,...general,
    ['Lectura y rutas','Primer paso y trayectoria hasta la pelota en jugadas comparables.'],
  ]},
  {label:'Bateador designado',positions:['DH'],attributes:[...offense,...general]},
];

export const pitchAttributeFields=[
  ['Tipo de lanzamiento','Código y nombre documentados. Se conserva cualquier discrepancia de clasificación para revisión.'],
  ['Velocidad','mph por tipo de lanzamiento. Se registra el rango junto al promedio cuando la fuente los publica.'],
  ['Calidad por lanzamiento','Valoración de scouting para ese envío. Su procedencia y revisión se documentan aparte de las mediciones.'],
  ['Movimiento horizontal','Pulgadas y dirección, con la perspectiva de la fuente registrada.'],
  ['Movimiento vertical','Pulgadas y definición de la medición. La caída total y el movimiento inducido se documentan por separado.'],
  ['Control por lanzamiento','Ubicación frente a una zona u objetivo conocido, cuando la fuente permita evaluarlo.'],
  ['Uso','Porcentaje de ese lanzamiento sobre el total registrado, con la cantidad de lanzamientos de la muestra.'],
];

export const attributeEvidenceStates=[
  ['Documentado','Medición o estadística identificada con fuente, período, liga, unidad y tamaño de muestra cuando corresponda.'],
  ['Estimado','Se apoya en una estadística indirecta o en un criterio de simulación. Registra el método y sus límites.'],
  ['Heredado por revisar','Valor numérico de V3.3 conservado como referencia para revisión.'],
  ['Pendiente','Falta evidencia suficiente para asignar un valor. El campo queda vacío.'],
  ['Aprobado','Valor o decisión que el usuario confirmó. Se conserva su alcance original.'],
];
