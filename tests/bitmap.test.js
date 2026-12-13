const test = require('node:test');
const assert = require('node:assert/strict');
const Bitmap = require('../bitmap.js');
test('all three classic sample grids survive RGBA round-trips', () => {
  for (const key of ['cat','surprise','blink']) {
    const source = require('../samples/' + key + '.json');
    assert.deepEqual(Bitmap.encode(Bitmap.decode(source)),source);
  }
});
test('reject oversized grids and malformed color data', () => {
  assert.throws(()=>Bitmap.blank(300,50));
  assert.throws(()=>Bitmap.decode({rowCount:1,colCount:1,gridData:[[{r:0,g:0,b:0,a:300}]]}));
});
test('connect both ends even when only two pointer events arrive', () => {
  for (const [x,y] of [[0,32],[31,1],[7,10],[1,0],[10,10]]) {
    const path=[];
    Bitmap.line(10,10,x,y,(a,b)=>path.push([a,b]));
    assert.deepEqual(path.at(-1),[x,y]);
    assert.equal(path.length,1+Math.max(Math.abs(x-10),Math.abs(y-10)));
    path.slice(1).forEach(([x,y],i)=>assert.equal(Math.max(Math.abs(path[i][0]-x),Math.abs(path[i][1]-y)),1));
  }
});
test('flood fill stops at a boundary and merges transparent colors', () => {
  const img=Bitmap.blank(5,5);
  for (let i=2;i<25;i+=5) img.pixels[i]=255;
  img.pixels[0]=0xffffff00;
  Bitmap.fill(img,1,1,0xff00ffff);
  assert.deepEqual([...img.pixels.slice(0,5)],[0xff00ffff,0xff00ffff,255,0,0]);
  const large=Bitmap.blank(256,256);
  Bitmap.fill(large,0,0,255);
  assert.ok(large.pixels.every(p=>p===255));
});
test('resize keeps the top left and clears the padding',()=>{
  const original=Bitmap.blank(2,2);
  original.pixels.set([1,2,3,4]);
  assert.deepEqual([...Bitmap.resize(original,3,2).pixels],[1,2,0,3,4,0]);
});
