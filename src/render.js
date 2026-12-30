export async function decode(file) {
  if (!file || !file.size) throw new Error('No se pudo abrir la foto.')
  try {
    return await createImageBitmap(file, {imageOrientation:'from-image'})
  } catch {
    if (/\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/.test(file.type)) {
      const {heicTo}=await import('heic-to')
      return await heicTo({blob:file,type:'bitmap'})
    }
    throw new Error('Usá una foto JPG, PNG, WebP, AVIF o HEIC.')
  }
}

function processFilm(data, width, height, film) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    const fail=()=>{worker.terminate(); reject(new Error('No se pudo revelar esta foto.'))}
    worker.onerror=fail
    worker.onmessage=({data})=>{
      worker.terminate()
      if (data.error) reject(new Error('Revelado interrumpido.'))
      else resolve(new ImageData(new Uint8ClampedArray(data.buffer),width,height))
    }
    worker.postMessage({width,height,film,buffer:data.buffer},[data.buffer])
  })
}

export async function render(photo,film,maxEdge=Infinity) {
  const ratio=Math.min(1,maxEdge/Math.max(photo.width,photo.height))
  const w=Math.max(1,Math.round(photo.width*ratio)), h=Math.max(1,Math.round(photo.height*ratio))
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  try {
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
    if(!ctx) throw new Error('La foto es demasiado grande para este dispositivo.')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,w,h)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(photo,0,0,w,h)
    if(film!=='original'){
      const image=await processFilm(ctx.getImageData(0,0,w,h).data,w,h,film)
      ctx.putImageData(image,0,0)
    }
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>{
      if(blob) resolve(blob)
      else reject(new Error('La foto supera el tamaño admitido por tu navegador.'))
    },'image/jpeg',.97))
  } finally {
    canvas.width=canvas.height=0
  }
}
