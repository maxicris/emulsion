import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {develop} from '../src/film.js'
const render=(film,value)=>{
  const px=new Uint8ClampedArray(256*128*4).fill(value)
  for(let i=3;i<px.length;i+=4) px[i]=255
  return develop(px,256,128,film)
}
function stats(film,value,channel){
  const c=render(film,value).filter((_,i)=>i%4===channel)
  const mean=c.reduce((a,b)=>a+b,0)/c.length
  const sd=Math.sqrt(c.reduce((a,b)=>a+(b-mean)**2,0)/c.length)
  return {mean,sd}
}
test('Same photo gets repeatable grain. Alpha survives.',()=>{
  for(const film of ['fuji','lucky','cinestill']){
    const image=render(film,128)
    assert.deepEqual(image,render(film,128))
    assert(image.every((v,i)=>i%4!==3||v===255))
  }
})
test('Fuji has cool green shadows, gently warm highlights and finer grain than Lucky',()=>{
  assert(stats('fuji',64,1).mean>stats('fuji',64,2).mean)
  assert(stats('fuji',64,2).mean>stats('fuji',64,0).mean)
  const warmth=stats('fuji',224,0).mean-stats('fuji',224,2).mean
  assert(warmth>0 && warmth<12)
  assert(stats('lucky',128,0).mean>stats('lucky',128,2).mean)
  assert(stats('fuji',128,1).sd<stats('lucky',128,1).sd)
})
test('Fuji enhances primary colors while limiting saturation on warm skin tones',()=>{
  function chromaGain(rgb){
    const px=new Uint8ClampedArray(64*64*4)
    for(let i=0;i<px.length;i+=4)px.set([...rgb,255],i)
    develop(px,64,64,'fuji')
    const means=rgb.map((_,channel)=>{
      let sum=0
      for(let i=channel;i<px.length;i+=4)sum+=px[i]
      return sum/(px.length/4)
    })
    return (Math.max(...means)-Math.min(...means))/(Math.max(...rgb)-Math.min(...rgb))
  }
  const skin=chromaGain([190,140,115])
  assert(skin>.95 && skin<1.15)
  for(const rgb of [[185,90,90],[72,128,185],[190,188,90]]){
    assert(chromaGain(rgb)>skin)
  }
})
test('Greater contrast on Lucky and consistent tonal order',()=>{
  function contrast(stock){
    const curve=[0,32,64,128,192,224,255].map(v=>stats(stock,v,1).mean)
    for(let i=1;i<curve.length;i++)assert(curve[i]>curve[i-1])
    return curve[4]-curve[2]
  }
  assert(contrast('lucky')>contrast('fuji'))
})

test('800T keeps color and cool shadows, with more grain than Fuji 200',()=>{
  const input=new Uint8ClampedArray([200,40,20,255,30,180,0,128,0,20,250,255])
  const result=develop(input,3,1,'cinestill')
  assert(result[0]>result[1] && result[5]>result[4] && result[10]>result[9])
  assert.equal(result[7],128)
  assert(stats('cinestill',128,0).sd>stats('fuji',128,0).sd)
  assert(stats('cinestill',64,2).mean>stats('cinestill',64,0).mean)
})
test('800T halo surrounds a light, preserving its center and distant shadows',()=>{
  for(const scale of [1,6]){
    const w=300*scale,h=100*scale
    const dark=new Uint8ClampedArray(w*h*4).fill(25)
    const lit=dark.slice()
    for(let y=40*scale;y<60*scale;y++)lit.fill(255,(y*w+140*scale)*4,(y*w+160*scale)*4)
    develop(dark,w,h,'cinestill')
    develop(lit,w,h,'cinestill')
    const edge=(50*scale*w+140*scale-1)*4
    const center=edge+40*scale
    assert(lit[edge]-dark[edge]>30)
    assert(lit[edge+1]-dark[edge+1]<20)
    assert(lit[center+1]>235)
    assert.equal(lit[edge-100*scale],dark[edge-100*scale])
  }
})

const stocks=['fuji','lucky','cinestill']
function stripes(film,width,band){
  // Compare alternating fine lines to broad bands at the same exposure.
  const height=40
  const data=new Uint8ClampedArray(width*height*4)
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const i=(y*width+x)*4
      data.fill(Math.floor(x/band)%2?150:106,i,i+3)
      data[i+3]=255
    }
  }
  develop(data,width,height,film)
  let delta=0
  for(let i=0;i<data.length;i+=4){
    const x=i/4%width
    delta+=(Math.floor(x/band)%2?1:-1)*data[i+1]
  }
  return delta*2/(width*height)
}

test('Fine digital edges soften more than broad shapes at preview and export sizes',()=>{
  for(const film of stocks){
    for(const scale of [1,2]){
      const broad=stripes(film,1280*scale,64*scale)
      const fine=stripes(film,1280*scale,scale)
      assert(broad>39,film+' lost large-scale contrast')
      assert(fine>.13*broad && fine<.72*broad,film+' detail retention')
    }
  }
})
test('Film grain has local texture and tapers towards white and black',()=>{
  for(const film of stocks){
    const mid=stats(film,128,1).sd
    assert(mid>stats(film,8,1).sd*1.7)
    assert(mid>stats(film,248,1).sd*2.5)
    const data=render(film,128)
    let near=0,far=0
    for(let y=0;y<128;y++)for(let x=0;x<240;x++){
      const i=4*(256*y+x)+1
      near+=(data[i]-data[i+4])**2
      far+=(data[i]-data[i+64])**2
    }
    assert(near<far*.94 && near>far*.35,film+' grain should be partially correlated')
  }
})
test('Neutral highlights spread locally on the color negatives without a red fringe',()=>{
  const width=1024,height=80
  for(const film of ['fuji','lucky']){
    const dark=new Uint8ClampedArray(width*height*4).fill(25)
    const lit=dark.slice()
    for(let y=20;y<60;y++)lit.fill(255,(y*width+492)*4,(y*width+532)*4)
    develop(dark,width,height,film)
    develop(lit,width,height,film)
    const edge=(40*width+489)*4
    const spread=[0,1,2].map(c=>lit[edge+c]-dark[edge+c])
    assert(Math.min(...spread)>2)
    assert(Math.max(...spread)-Math.min(...spread)<5)
    assert.equal(lit[edge-200],dark[edge-200])
  }
})
