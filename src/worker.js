import { develop } from './film.js'

self.onmessage = ({data:{width,height,film,buffer}}) => {
  try {
    develop(new Uint8ClampedArray(buffer),width,height,film)
    self.postMessage({buffer},[buffer])
  } catch {
    self.postMessage({error:true})
  }
}
