export function sectionNav(label,sections,active){
  return `<nav class="club-section-nav" aria-label="${label}">${sections.map(([id,name])=>
    `<button type="button" class="button club-section-link" data-act="club-section" data-id="${id}"
      aria-controls="club-panel-${id}" aria-pressed="${id===active}">${name}</button>`).join('')}</nav>`;
}

export function sectionPanel(id,active,content){
  return `<div class="club-panel" id="club-panel-${id}" data-club-panel="${id}" ${id===active?'':'hidden'}>${content}</div>`;
}

export function positionChip(position,escape){
  return `<span class="position-chip" aria-label="Posición ${escape(position??'pendiente')}">${escape(position??'—')}</span>`;
}

export function ratingBadge(ovr,escape){
  const value=Number.isInteger(ovr)?ovr:'—';
  return `<span class="rating-badge" aria-label="OVR ${value==='—'?'pendiente':escape(value)}">
    <strong>${escape(value)}</strong><small>OVR</small></span>`;
}
