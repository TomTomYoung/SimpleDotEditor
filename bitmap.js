// A pixel is an unsigned RRGGBBAA word. Keep the byte order independent of the host.
const Bitmap = (() => {
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 256;
  function blank(w, h) {
    if (!valid(w) || !valid(h)) throw Error('縦横とも1〜256マスで指定してください。');
    return { w, h, pixels: new Uint32Array(w * h) };
  }
  function pack(r, g, b, a) {
    return ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
  }
  function decode({ colCount: w, rowCount: h, gridData: rows }) {
    const art = blank(w, h);
    const bad = () => { throw Error('JSONの行数、列数、RGBAの値を確認してください。'); };
    if (!Array.isArray(rows) || rows.length !== h) bad();
    rows.forEach((row, y) => {
      if (!Array.isArray(row) || row.length !== w) bad();
      row.forEach((cell, x) => {
        const bytes = ['r','g','b','a'].map(k => cell?.[k]);
        if (!bytes.every(n => Number.isFinite(n) && n >= 0 && n <= 255)) bad();
        art.pixels[y*w+x] = pack(...bytes.map(Math.round));
      });
    });
    return art;
  }
  function encode({ w, h, pixels }) {
    return { rowCount:h, colCount:w, cellWidth:16, cellHeight:16,
      gridData: Array.from({ length:h }, (_, y) => Array.from({ length:w }, (_, x) => {
        const p = pixels[y*w+x];
        return { r:p>>>24, g:p>>>16&255, b:p>>>8&255, a:p&255 };
      })) };
  }
  function resize(art, w, h) {
    const next = blank(w, h);
    for (let y=0; y<Math.min(art.h,h); y++) {
      next.pixels.set(art.pixels.subarray(y*art.w, y*art.w + Math.min(w,art.w)), y*w);
    }
    return next;
  }
  function line(x, y, endX, endY, put) {
    const dx=Math.abs(endX-x), dy=-Math.abs(endY-y);
    const sx=x<endX ? 1 : -1, sy=y<endY ? 1 : -1;
    let err=dx+dy;
    while (true) {
      put(x,y);
      if (x===endX && y===endY) break;
      const e2=err*2;
      if (e2>=dy) { err+=dy; x+=sx; }
      if (e2<=dx) { err+=dx; y+=sy; }
    }
  }
  function fill({w,h,pixels}, x, y, color) {
    const start = y*w+x, old = pixels[start];
    if (old === color || (!(old & 255) && !(color & 255))) return;
    const stack = [start];
    while (stack.length) {
      const i=stack.pop();
      if (pixels[i] !== old && ((old & 255) || (pixels[i] & 255))) continue;
      pixels[i]=color;
      if (i%w) stack.push(i-1);
      if (i%w < w-1) stack.push(i+1);
      if (i >= w) stack.push(i-w);
      if (i < w*(h-1)) stack.push(i+w);
    }
  }
  return { blank, pack, decode, encode, resize, line, fill };
})();
if (typeof module !== 'undefined') module.exports = Bitmap;
