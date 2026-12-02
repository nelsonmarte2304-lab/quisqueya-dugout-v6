import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('B17.1 identifica inequívocamente la entrega en el HTML, interfaz, manual, package.json y servidor',()=>{
  assert.match(read('../index.html'),/Quisqueya Dugout V6 — Bloque 17\.4/);
  assert.match(read('../js/ui/app.js'),/V6 · Bloque 17\.4/);
  assert.match(read('../js/ui/app.js'),/Laboratorio B2\.5\.28/);
  assert.match(read('../servidor_local.py'),/BLOCK = '17\.4'/);
  assert.match(read('../servidor_local.py'),/HOST,PORT='127\.0\.0\.1',8269/);
  assert.match(read('../LEEME.md'),/Quisqueya Dugout V6 — Bloque 17\.4/);
  assert.match(read('../package.json'),/6\.0\.0-block17\.4/);
});
test('B2.5.5 ofrece simulación directa y panel visible desde el inicio',()=>{
  const ui=read('../js/ui/lab-screen.js');
  assert.match(ui,/Simular batazo \+ fildeo \(1 clic · PROVISIONAL\)/);
  assert.match(ui,/Batazos simulados · velocidad y ángulo/);
  assert.doesNotMatch(ui,/Simular contacto \+ fildeo B2\.3/);
});
