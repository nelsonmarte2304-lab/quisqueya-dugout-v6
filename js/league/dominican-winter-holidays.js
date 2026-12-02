// Feriados nacionales que pueden coincidir con las fechas de la serie regular de prueba.
export function dominicanWinterHoliday(date){
  if(date.endsWith('-12-25'))return 'Navidad';
  if(date.endsWith('-01-01'))return 'Año Nuevo';
  if(date.slice(4,8)!=='-11-')return null;

  // Constitución: martes/miércoles al lunes anterior; jueves/viernes al siguiente.
  const constitution=new Date(Date.UTC(Number(date.slice(0,4)),10,6));
  const day=constitution.getUTCDay();
  if(day===2||day===3)constitution.setUTCDate(7-day);
  if(day===4||day===5)constitution.setUTCDate(14-day);
  return date===constitution.toISOString().slice(0,10)?'Día de la Constitución':null;
}
