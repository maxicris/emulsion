// Approximate positive scans, expressed in sRGB code values. Control points
// describe the toe, midtones and shoulder, not measured negative densities.
const points = [0, 12, 32, 64, 96, 128, 160, 192, 224, 244, 255]
const recipes = {
  fuji: {
    curves: [
      [9, 14, 28, 59, 96, 135, 172, 205, 231, 244, 250],
      [12, 18, 34, 66, 102, 137, 172, 203, 229, 242, 248],
      [12, 17, 32, 63, 97, 131, 164, 196, 223, 237, 245]
    ],
    saturation: .085, skinRed: 2, skinBlue: 5,
    sigma: 1.95, softness: .68, bloom: 34, falloff: .055,
    grain: 6.3, size: 1.24, chroma: .17, cluster: .52, seed: 46231
  },
  cinestill: {
    curves: [
      [8, 12, 23, 49, 82, 120, 162, 202, 233, 247, 253],
      [13, 20, 37, 71, 107, 145, 178, 206, 229, 241, 248],
      [19, 29, 50, 88, 125, 157, 186, 207, 224, 236, 242]
    ],
    saturation: .055, skinRed: 21, skinBlue: -15,
    sigma: 2.35, softness: .73, bloom: 18, falloff: .085,
    grain: 8.19, size: 1.62, chroma: .22, cluster: .62, seed: 32197
  },
  lucky: {
    curves: [
      [14, 17, 32, 66, 107, 148, 185, 216, 239, 248, 252],
      [10, 14, 27, 60, 101, 140, 177, 209, 234, 246, 250],
      [12, 15, 26, 51, 87, 125, 163, 196, 222, 236, 243]
    ],
    saturation: .13, skinRed: -4, skinBlue: 6,
    sigma: 2.65, softness: .78, bloom: 48, falloff: .115,
    grain: 7.92, size: 1.82, chroma: .24, cluster: .7, seed: 53029
  }
}

function curve(y) {
  // Cubic Hermite interpolation keeps the slope continuous across knots.
  const slope = y.map((v,i) => {
    const lo = Math.max(0, i-1), hi = Math.min(i+1, y.length-1)
    return (y[hi]-y[lo]) / (points[hi]-points[lo])
  })
  return Float32Array.from({length:256}, (_,x) => {
    const j = points.findIndex((p,i) => i && p >= x), i = j-1
    const span = points[j]-points[i], t = (x-points[i])/span
    return y[i] + (y[j]-y[i])*t*t*(3-2*t) +
      span*t*(1-t)*((1-t)*slope[i]-t*slope[j])
  })
}

const clamp = n => Math.min(1, Math.max(0,n))
// Seeded noise with a shared luminance component and smaller dye-cloud
// variation. Row buffers keep the memory cost proportional to image width.
function grainRows(width, size, seed) {
  let a = new Float32Array(Math.ceil(width/size)+2), b = new Float32Array(a.length)
  const rand = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  function fill(row) {
    for (let i=0;i<row.length;i++) row[i]=(rand()+rand()+rand()-1.5)*2
  }
  fill(b)
  let line=-1
  return y => {
    const v = y/size, t=v-Math.floor(v)
    if (Math.floor(v)!==line) {
      line=Math.floor(v)
      ;[a,b]=[b,a]
      fill(b)
    }
    return x => {
      const u=x/size, i=Math.floor(u), s=u-i
      return (a[i]*(1-s)+a[i+1]*s)*(1-t) + (b[i]*(1-s)+b[i+1]*s)*t
    }
  }
}

// Two passes of a separable box blur approximate light scattering. Clamp
// the samples at the frame boundary so a solid sky stays uniform.
function diffuse(source,w,h,radius,tmp) {
  const out=new Float32Array(source.length)
  function blur(input,output,length,count,stride,line) {
    for(let n=0,base=0;n<count;n++,base+=line){
      let sum=0
      for(let k=-radius;k<=radius;k++) sum+=input[base+Math.max(0,Math.min(length-1,k))*stride]
      for(let k=0;k<length;k++){
        output[base+k*stride]=sum/(radius*2+1)
        sum+=input[base+Math.min(length-1,k+radius+1)*stride]-input[base+Math.max(0,k-radius)*stride]
      }
    }
  }
  for(let pass=0;pass<2;pass++){
    blur(pass?out:source,tmp,w,h,1,w)
    blur(tmp,out,h,w,w,1)
  }
  return out
}

function highlights(r,g,b){
  const energy=.43*Math.max(r,g,b)+.57*(.3*r+.6*g+.1*b)
  const v=clamp((energy-193)/60)
  return v*v
}

function lightSpread(pixels,width,height,cine){
  // Keep memory bounded for full-size phone photos. Radii are relative
  // to the frame so the preview and the exported scan look alike.
  const step=Math.ceil(Math.max(width,height)/(cine?1400:800))
  const w=Math.ceil(width/step), h=Math.ceil(height/step)
  const mask=new Float32Array(w*h), tmp=new Float32Array(w*h)
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      const right=Math.min((x+1)*step,width), bottom=Math.min((y+1)*step,height)
      let sum=0
      for(let j=y*step;j<bottom;j++){
        for(let i=(j*width+x*step)*4;i<(j*width+right)*4;i+=4){
          sum+=highlights(pixels[i],pixels[i+1],pixels[i+2])
        }
      }
      mask[y*w+x]=sum/((right-x*step)*(bottom-y*step))
    }
  }
  const tight=diffuse(mask,w,h,Math.max(1,Math.round(Math.max(w,h)*(cine ? .0025 : .0035))),tmp)
  const wide=diffuse(mask,w,h,Math.max(2,Math.round(Math.max(w,h)*.008)),tmp)
  for(let i=0;i<mask.length;i++) mask[i]=.75*tight[i]+.25*wide[i]
  return (x,y)=>{
    if(step===1) return mask[y*w+x]
    const u=Math.max(0,(x+.5)/step-.5), v=Math.max(0,(y+.5)/step-.5)
    const a=Math.floor(u), b=Math.floor(v), dx=u-a, dy=v-b
    const i=b*w+a, j=Math.min(b+1,h-1)*w+a, d=a<w-1?1:0
    return (mask[i]*(1-dx)+mask[i+d]*dx)*(1-dy)+(mask[j]*(1-dx)+mask[j+d]*dx)*dy
  }
}

// Approximate optical resolution before the grain is formed. Store only
// the rows needed by the separable Gaussian, even for full-size exports.
// Each source row is read before develop() overwrites it.
function lensRows(pixels,width,height,sigma) {
  const radius=Math.min(16,Math.ceil(2.6*sigma))
  const count=radius*2+1
  const weights=Float32Array.from({length:count},(_,k)=>Math.exp(-.5*((k-radius)/sigma)**2))
  const norm=weights.reduce((a,b)=>a+b,0)
  for(let k=0;k<count;k++)weights[k]/=norm
  const rows=Array.from({length:count},()=>new Float32Array(width*3))
  const out=new Float32Array(width*3)
  let loaded=-1
  return y=>{
    while(loaded<Math.min(y+radius,height-1)){
      const row=rows[++loaded%count], start=loaded*width*4
      for(let x=0,j=0;x<width;x++,j+=3){
        let r=0,g=0,b=0
        for(let k=0;k<count;k++){
          const i=start+4*Math.min(width-1,Math.max(0,x+k-radius)), w=weights[k]
          r+=pixels[i]*w
          g+=pixels[i+1]*w
          b+=pixels[i+2]*w
        }
        row[j]=r
        row[j+1]=g
        row[j+2]=b
      }
    }
    out.fill(0)
    for(let k=0;k<count;k++){
      const row=rows[Math.min(height-1,Math.max(0,y+k-radius))%count], weight=weights[k]
      for(let i=0;i<out.length;i++)out[i]+=row[i]*weight
    }
    return out
  }
}

export function develop(pixels, width, height, film) {
  const profile=recipes[film]
  if (!profile) throw new Error('Rollo desconocido')
  const [red,green,blue]=profile.curves.map(curve)
  const cine=film==='cinestill'
  const scale=Math.max(width,height)/3000
  const glow=lightSpread(pixels,width,height,cine)
  const focus=lensRows(pixels,width,height,Math.max(.66,scale*profile.sigma))
  const {skinRed,skinBlue}=profile

  // Fine dye grains and larger, irregular clouds respond differently
  // to changes of resolution. Keep the secondary texture in previews.
  const size=Math.max(1,scale*profile.size)
  const cloudSize=Math.max(1.4*profile.size,scale*profile.size*2.85)
  const grain=grainRows(width,size,profile.seed)
  const clusters=grainRows(width,cloudSize,profile.seed+197)
  const dye=grainRows(width,cloudSize*.84,profile.seed+571)
  const strength=profile.grain*Math.min(1.28,.72+.55*scale)
  const opticalMix=profile.softness*Math.min(1,.68+scale)
  for(let y=0;y<height;y++){
    const soft=focus(y)
    const fineNoise=grain(y), clumps=clusters(y), color=dye(y)
    const dy=(2*y+1)/height-1
    for(let x=0,i=y*width*4,j=0;x<width;x++,i+=4,j+=3){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
      const Y=.2126*r+.7152*g+.0722*b, luma=Y/255
      const range=Math.max(r,g,b)-Math.min(r,g,b)
      const skin=clamp((r-g)/25)*clamp((g-b+6)/24)*clamp((185-range)/85)
      const mid=4*luma*(1-luma)

      // Ease the microcontrast of fine details while retaining the shape
      // of strong boundaries. Leave a little more softness at the corners.
      const dx=(2*x+1)/width-1, field=.5*(dx*dx+dy*dy)
      const difference=.2126*soft[j]+.7152*soft[j+1]+.0722*soft[j+2]-Y
      const spill=Math.max(0,glow(x,y)-highlights(r,g,b))*(1-luma)
      // On 800T avoid counting a point light twice in the optical blur
      // and in the red halo. Keep neutral detail away from lights intact.
      const glare=cine?Math.max(0,difference)*clamp(spill*6)*.12:0
      const blend=opticalMix*(1+.12*field)*(1-.48*clamp(Math.abs(difference)/75))/(1+glare)
      const falloff=1-profile.falloff*field*field*(1-luma*luma)
      const R=red[Math.round((r+(soft[j]-r)*blend)*falloff)]
      const G=green[Math.round((g+(soft[j+1]-g)*blend)*falloff)]
      const B=blue[Math.round((b+(soft[j+2]-b)*blend)*falloff)]
      const gray=.2126*R+.7152*G+.0722*B
      const saturation=profile.saturation*(1-skin)*clamp((240-range)/100)

      // Bright light diffuses into nearby darker tones. Only the 800T
      // profile adds a red component from light returning through the base.
      const bloom=spill*profile.bloom
      const halo=cine?spill*202:0
      const amplitude=strength*(.16+.84*mid)*(1.28-.55*luma)
      const coarse=clumps(x)
      const texture=amplitude*(.67*fineNoise(x)*(1+.12*coarse)+profile.cluster*coarse)
      const tint=color(x)*amplitude*profile.chroma
      pixels[i]=R+(R-gray)*saturation+texture+tint+skinRed*skin*mid+bloom+halo
      pixels[i+1]=G+(G-gray)*saturation+texture-tint*.48+bloom*.96+halo*.095
      pixels[i+2]=B+(B-gray)*saturation+texture+tint*.7+skinBlue*skin*mid+bloom*.89+halo*.035
    }
  }
  return pixels
}
