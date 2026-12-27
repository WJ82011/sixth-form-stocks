baseline => {
  const sheets = [...document.styleSheets].filter(s =>
    s.href && new URL(s.href).pathname === '/desk-edition.css');
  if (!sheets.length || sheets.some(s => s.disabled)) throw Error('Unexpected stylesheet state');
  const keys = 'color backgroundColor backgroundImage display position fontFamily fontSize fontWeight lineHeight borderRadius borderTop borderBottom borderLeft borderRight padding margin boxShadow textTransform textAlign letterSpacing opacity overflow gap minWidth minHeight maxWidth'.split(' ');
  const elements = [...document.querySelectorAll('body,body *')];
  function snapshot() {
    return elements.map(el => {
      if (!el.getClientRects().length) return null;
      const c = getComputedStyle(el), r = el.getBoundingClientRect();
      return [...keys.map(k => c[k]),r.x,r.y,r.width,r.height];
    });
  }
  const current = snapshot();
  const styles = sheets.map(sheet => {
    const style = document.createElement('style');
    style.textContent = baseline;
    sheet.ownerNode.after(style);
    sheet.disabled = true;
    return style;
  });
  let prior;
  try {
    if (styles.some(s => !s.sheet?.cssRules.length)) throw Error('Baseline did not load');
    prior = snapshot();
  } finally {
    styles.forEach(s => s.remove());
    sheets.forEach(s => s.disabled = false);
  }
  const diffs = {};
  const fields = keys.concat('x','y','width','height');
  current.forEach((row,i) => {
    const old = prior[i], el = elements[i], id = el.id || el.tagName;
    if (!row || !old) {
      if (row !== old) diffs.rendered ??= id;
      return;
    }
    row.forEach((v,j) => {
      if (v !== old[j]) diffs[fields[j]] ??= [id,old[j],v];
    });
  });
  return {copies:sheets.length, rendered:current.filter(Boolean).length, diffs};
}
