import test from 'node:test';
import assert from 'node:assert/strict';
import {dogRect} from '../larica-camera.js';

test('Larica mantém as proporções e cabe inteira mesmo nas bordas',()=>{
  const dog=734/960;
  for(const aspect of [9/16,3/4,1,4/3,16/9]){
    for(const size of [.12,.36,.98]){
      for(const x of [-1,.5,2])for(const y of [-1,.5,2]){
        const box=dogRect(aspect,dog,size,x,y);
        assert.ok(box.left>=0&&box.top>=0);
        assert.ok(box.left+box.width<=1&&box.top+box.height<=1);
        assert.ok(Math.abs(box.width*aspect/box.height-dog)<1e-8);
      }
    }
  }
});

test('o zoom preserva o centro quando há espaço no enquadramento',()=>{
  for(const size of [.12,.36,.5]){
    const {left,top,width,height}=dogRect(.75,734/960,size,.6,.65);
    assert.ok(Math.abs(left+width/2-.6)<1e-8);
    assert.ok(Math.abs(top+height/2-.65)<1e-8);
  }
});
