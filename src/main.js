import '@fontsource/courier-prime/latin-400.css'
import '@fontsource/courier-prime/latin-700.css'
import './style.css'
import {decode,render} from './render.js'

const asset=path=>import.meta.env.BASE_URL+path
const films=[
  {id:'fuji',name:'Fujifilm 200',facts:'35 mm · ISO 200 · Luz día',camera:'Plegable de cuero',
    text:'Grano fino y tonos de piel naturales. A la luz del día se destacan los rojos, los azules y los amarillos. Las sombras son frescas y las luces, apenas cálidas. 36 exposiciones · Proceso C-41.'},
  {id:'lucky',name:'Lucky Color 400',facts:'35 mm · ISO 400 · Luz día',camera:'Instantánea con arcoíris',
    text:'Colores intensos, amarillos cálidos y sombras profundas. El grano se agrupa en los tonos medios y los detalles finos tienen bordes más suaves.'},
  {id:'cinestill',name:'CineStill 800T',facts:'35 mm · ISO 800 · Tungsteno',camera:'Cámara de fuelle negra',
    text:'Película de cine para luz de tungsteno. El grano se nota en las sombras y los tonos medios. Con luz de día aparecen tonos azulados. De noche, las luces intensas pueden dejar un halo rojizo.'}
]
const $=s=>document.querySelector(s)
const home=$('#home'), results=$('#results'), prints=$('#prints'), info=$('#info'), viewer=$('#viewer')
const file=$('#file'), progress=$('#progress')
const mobile=matchMedia('(max-width: 760px)')
let source, urls=[], selected=0, busy=false, messageTimer, zoomURL
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function playLab(){
  prints.classList.remove('printing')
  void prints.offsetWidth
  prints.classList.add('printing')
}

const items=films.map(({id,name,camera},index)=>{
  const card=document.createElement('article')
  card.innerHTML=`
    <button class="camera" data-film="${id}" aria-label="Activar flash de ${name}">
      <img src="${asset('camara-'+id+'.webp')}" alt="${camera}" draggable="false">
      <span class="flash" aria-hidden="true"></span>
    </button>
    <div class="slot">
      <div class="paper">
        <button class="print" aria-label="Ampliar ${name}" aria-haspopup="dialog">
          <img class="photo" alt="${name}" draggable="false">
          <img class="proof" alt="" draggable="false">
          <img class="zoom" data-icon="magnifying-glass-plus" alt="">
        </button>
        <button class="caption" aria-label="Ficha de ${name}">
          <img class="pack" src="${asset(id+'.webp')}" alt="">
          <span>${name}</span>
          <img data-icon="info" alt="">
        </button>
      </div>
    </div>`
  card.style.setProperty('--order',index)
  const cameraButton=card.querySelector('.camera')
  cameraButton.disabled=reduced.matches
  const flash=cameraButton.querySelector('.flash')
  cameraButton.onclick=()=>flash.classList.add('lit')
  flash.onanimationend=flash.onanimationcancel=()=>flash.classList.remove('lit')
  const print=card.querySelector('.print')
  let hold, held=false
  print.onclick=e=>{if(!held||e.detail===0)openViewer(index)}
  print.oncontextmenu=e=>e.preventDefault()
  card.querySelector('.caption').onclick=()=>openInfo(films[index])
  print.onpointerdown=e=>{
    if(e.button!==0)return
    held=false
    print.setPointerCapture(e.pointerId)
    hold=setTimeout(()=>{
      held=true
      card.classList.add('reveal')
    },330)
  }
  print.onlostpointercapture=print.onpointercancel=print.onpointerup=()=>{
    clearTimeout(hold); card.classList.remove('reveal')
  }
  prints.append(card)
  return card
})
reduced.onchange=()=>items.forEach(card=>card.querySelector('.camera').disabled=reduced.matches)
document.querySelectorAll('[data-icon]').forEach(img=>img.src=asset('icons/'+img.dataset.icon+'.svg'))

function message(text){
  clearTimeout(messageTimer)
  const msg=$('#message')
  ;(viewer.open?viewer:document.body).append(msg)
  msg.textContent=text
  msg.hidden=false
  messageTimer=setTimeout(()=>msg.hidden=true,4800)
}
function choose(index,scroll=true){
  selected=index
  if(scroll&&mobile.matches)items[index].scrollIntoView({inline:'center',block:'nearest'})
}
let scrollTimer
prints.onscroll=()=>{
  clearTimeout(scrollTimer)
  scrollTimer=setTimeout(()=>{
    if(!mobile.matches||results.hidden||viewer.open)return
    const center=prints.getBoundingClientRect().left+prints.clientWidth/2
    const index=items.findIndex(item=>{
      const box=item.getBoundingClientRect()
      return box.left<=center&&box.right>=center
    })
    if(index!==-1&&index!==selected)choose(index,false)
  },90)
}
mobile.onchange=()=>{if(!results.hidden)choose(selected)}

function openInfo(film){
  $('#pack').src=asset(film.id+'.webp')
  $('#filmName').textContent=film.name
  $('#facts').textContent=film.facts
  $('#details').textContent=film.text
  info.showModal()
}
for(const dialog of [info,viewer]){
  dialog.querySelector('.close').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
}

function clearPhoto(){
  source?.bitmap.close()
  source=null
  urls.forEach(URL.revokeObjectURL)
  urls=[]
  prints.querySelectorAll('.photo,.proof').forEach(img=>img.removeAttribute('src'))
}
// Keep browser navigation available without putting photo data in history.
window.addEventListener('popstate',event=>{
  if(!source)return
  if(info.open)info.close()
  if(viewer.open)viewer.close()
  const showResults=Boolean(event.state?.emulsionResults)
  results.hidden=!showResults
  home.hidden=showResults
  window.scrollTo(0,0)
  const target=showResults?items[selected].querySelector('.print'):$('.pick')
  target.focus({preventScroll:true})
})
const delay=t=>new Promise(done=>setTimeout(done,t))
async function loadPhoto(input){
  if(!input||busy||saving||document.querySelector('dialog[open]'))return
  busy=true
  $('#message').hidden=true
  let bitmap
  document.body.classList.add('working')
  progress.hidden=false
  try{
    const wait=delay(reduced.matches?0:320)
    bitmap=await decode(input)
    const blobs=await Promise.all([...films.map(f=>render(bitmap,f.id,1600)),render(bitmap,'original',1600)])
    await wait
    clearPhoto()
    splitPercent=null
    source={bitmap,file:input,fullSizePreviews:Math.max(bitmap.width,bitmap.height)<=1600?blobs:null}
    urls=blobs.map(b=>URL.createObjectURL(b))
    items.forEach((el,i)=>{
      el.querySelector('.photo').src=urls[i]
      el.querySelector('.proof').src=urls.at(-1)
      el.classList.remove('reveal')
    })
    await Promise.allSettled([...prints.querySelectorAll('.photo')].map(img=>img.decode()))
    if(!history.state?.emulsionResults)history.pushState({emulsionResults:true},'')
    home.hidden=true
    results.hidden=false
    prints.scrollLeft=0
    choose(0,false)
    window.scrollTo(0,0)
    items[0].querySelector('.print').focus({preventScroll:true})
    playLab()
  }catch(error){
    bitmap?.close()
    message(error.name==='Error'?error.message:'No pudimos abrir esa imagen. Probá con una foto JPG o PNG.')
  }finally{
    progress.hidden=true
    document.body.classList.remove('working')
    busy=false
  }
}
$('.pick').onclick=()=>{if(!busy)file.click()}
file.onchange=()=>{loadPhoto(file.files[0]);file.value=''}
const drop=$('#drop')
function dragActive(active){
  $('.upload').classList.toggle('dragging',active)
  drop.hidden=!active||!home.hidden
}
window.addEventListener('dragover',e=>{
  e.preventDefault()
  if(!busy&&e.dataTransfer.types.includes('Files')&&!document.querySelector('dialog[open]'))dragActive(true)
})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)dragActive(false)})
window.addEventListener('drop',e=>{
  e.preventDefault();dragActive(false)
  loadPhoto(e.dataTransfer.files[0])
})

// One split per uploaded photo. Zero is a valid position, null means off.
let splitPercent=null
const toggle=$('.compare'), download=$('.save'), divider=$('#divider')
const comparison=$('#comparison'), frame=$('#frame'), original=$('#original')
let originalURL, originalTask
async function loadOriginal(){
  if(originalURL||originalTask||Math.max(source.bitmap.width,source.bitmap.height)<=1600)return
  const task=originalTask=render(source.bitmap,'original')
  try{
    const blob=await task
    if(task===originalTask){
      originalURL=URL.createObjectURL(blob)
      original.src=originalURL
    }
  }catch{ /* Keep the preview on devices with limited memory. */ }
  finally{if(task===originalTask)originalTask=null}
}
function positionSplit(){
  if(splitPercent===null)return
  // The handle follows the visible area. Both layers share the same zoom and pan.
  const x=comparison.clientWidth*splitPercent/100
  original.style.setProperty('--split',(pan.scrollLeft+x)+'px')
  divider.style.left=x+'px'
  divider.classList.toggle('edge',x<62||comparison.clientWidth-x<62)
}
function updateComparison(){
  const active=splitPercent!==null, value=splitPercent
  original.hidden=divider.hidden=!active
  toggle.setAttribute('aria-checked',String(active))
  if(active){
    divider.setAttribute('aria-valuenow',String(value))
    divider.setAttribute('aria-valuetext',value+' % original, '+(100-value)+' % revelado')
    loadOriginal()
    positionSplit()
  }
  const label=value===100?'Descargar original':'Descargar'
  download.querySelector('span').textContent=label
  download.setAttribute('aria-label',value===100?label:label+' '+films[selected].name)
  download.title=download.getAttribute('aria-label')
}
toggle.onclick=()=>{
  splitPercent=splitPercent===null?50:null
  updateComparison()
}
function setSplit(value){
  splitPercent=Math.max(0,Math.min(100,Math.round(value)))
  updateComparison()
}
divider.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  divider.setPointerCapture(e.pointerId)
}
divider.onpointermove=e=>{
  if(!divider.hasPointerCapture(e.pointerId))return
  const bounds=comparison.getBoundingClientRect()
  setSplit(100*(e.clientX-bounds.left)/bounds.width)
}
divider.onkeydown=e=>{
  const step=e.shiftKey?10:1, v=splitPercent
  const keys={ArrowLeft:v-step,ArrowRight:v+step,ArrowDown:v-step,ArrowUp:v+step,Home:0,End:100}
  if(!Object.hasOwn(keys,e.key))return
  e.preventDefault()
  e.stopPropagation()
  setSplit(keys[e.key])
}
download.onclick=()=>savePhoto(selected)
// The viewer and download share one full-size JPEG per open slide.
let saving=0, fullScan
function fullResolution(index){
  if(source.fullSizePreviews)return source.fullSizePreviews[index]
  if(!fullScan){
    const pending=render(source.bitmap,films[index].id)
    fullScan=pending
    pending.catch(()=>{if(fullScan===pending)fullScan=null})
  }
  return fullScan
}
async function savePhoto(index){
  if(download.disabled||busy||!source)return
  const {file}=source
  const id=splitPercent===100?'original':films[index].id
  saving++
  download.disabled=true
  download.classList.add('saving')
  try{
    const blob=id==='original'?file:await fullResolution(index)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=id==='original'?file.name:file.name.replace(/\.[^.]+$/,'')+'-emulsion-'+id+'.jpg'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{
    message('No pudimos exportar esta imagen a tamaño completo. Probá con una foto más chica.')
  }finally{
    saving--
    download.disabled=false
    download.classList.remove('saving')
  }
}

const pan=$('#pan'), detail=$('#developed')
pan.onscroll=positionSplit
let scale=1, drag, version=0, renderTimer
function zoom(next){
  const cx=(pan.scrollLeft+pan.clientWidth/2)/pan.scrollWidth
  const cy=(pan.scrollTop+pan.clientHeight/2)/pan.scrollHeight
  scale=Math.min(8,Math.max(1,next))
  const ratio=source.bitmap.width/source.bitmap.height
  const width=Math.min(pan.clientWidth,pan.clientHeight*ratio)*scale
  frame.style.width=width+'px'
  frame.style.height=width/ratio+'px'
  comparison.style.width=Math.min(width,pan.clientWidth)+'px'
  comparison.style.height=Math.min(width/ratio,pan.clientHeight)+'px'
  pan.scrollLeft=cx*pan.scrollWidth-pan.clientWidth/2
  pan.scrollTop=cy*pan.scrollHeight-pan.clientHeight/2
  positionSplit()
  pan.classList.toggle('magnified',scale>1)
  $('#minus').disabled=scale<=1
  $('#plus').disabled=scale>=8
}
function releaseZoom(){
  fullScan=null
  clearTimeout(renderTimer)
  version++
  if(zoomURL)URL.revokeObjectURL(zoomURL)
  zoomURL=null
}
function openViewer(i){
  const first=!viewer.open
  choose(i,false)
  releaseZoom()
  const ticket=version
  const film=films[i]
  toggle.setAttribute('aria-label','Comparar original con '+film.name)
  detail.src=urls[i]
  detail.alt=film.name
  if(first)original.src=urls.at(-1)
  $('#zoomPack').src=asset(film.id+'.webp')
  $('#zoomName').textContent=film.name
  $('#zoomFacts').textContent=film.facts
  if(first)viewer.showModal()
  zoom(first?1:scale)
  updateComparison()
  if(source.fullSizePreviews)return
  // Let fast swipes settle before starting the full-resolution pass.
  renderTimer=setTimeout(async()=>{
    try{
      const large=await fullResolution(i)
      if(ticket===version){
        zoomURL=URL.createObjectURL(large)
        detail.src=zoomURL
      }
    }catch{ /* Keep the preview if the device cannot render the larger image. */ }
  },220)
}
function moveSlide(by){
  openViewer((selected+by+items.length)%items.length)
}
viewer.onclose=()=>{
  originalTask=null
  if(originalURL)URL.revokeObjectURL(originalURL)
  originalURL=null
  original.removeAttribute('src')
  releaseZoom()
  drag=null
  detail.removeAttribute('src')
  choose(selected)
  items[selected].querySelector('.print').focus({preventScroll:true})
}
$('#zoomInfo').onclick=()=>openInfo(films[selected])
$('#prev').onclick=()=>moveSlide(-1)
$('#next').onclick=()=>moveSlide(1)
viewer.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault()
    moveSlide(e.key==='ArrowLeft'?-1:1)
  }
}
$('#plus').onclick=()=>zoom(scale*2)
$('#minus').onclick=()=>zoom(scale/2)
pan.ondblclick=()=>zoom(scale===1?2:1)
window.addEventListener('resize',()=>{if(viewer.open)zoom(scale)})
for(const area of [pan,$('.legend')]){
  area.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('button'))return
    area.setPointerCapture(e.pointerId)
    drag={swipe:area!==pan||scale===1,x:e.clientX,y:e.clientY,left:pan.scrollLeft,top:pan.scrollTop}
  }
  area.onpointermove=e=>{
    if(!drag||drag.swipe||!e.isPrimary)return
    pan.scrollLeft=drag.left+drag.x-e.clientX
    pan.scrollTop=drag.top+drag.y-e.clientY
  }
  area.onpointerup=e=>{
    if(!drag||!e.isPrimary)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(drag.swipe&&Math.abs(dx)>42&&Math.abs(dx)>1.4*Math.abs(dy))moveSlide(dx<0?1:-1)
    drag=null
  }
  area.onlostpointercapture=area.onpointercancel=()=>drag=null
}
