import {unzipSync} from 'fflate'

// Import as a new virtual workspace. No archive path reaches the local file system.
export async function entries(file){
  const limit=180000000
  let total=0,count=0
  if(file.size>limit)throw Error('Archive trop volumineuse (180 Mo maximum).')
  const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    const parts=entry.name.split('/')
    if(entry.name.includes('\\')||entry.name.includes('\0')||parts.includes('..')||parts[0]===''||parts.length>150)
      throw Error('Chemin invalide dans cette archive.')
    if(parts.some(part=>['.git','node_modules','__MACOSX','__proto__'].includes(part)))return false
    total+=entry.originalSize
    if(total>limit||++count>15000)throw Error('Archive trop grande après extraction (180 Mo ou 15 000 éléments maximum).')
    return true
  }})
  const result=new Map()
  for(const [name,data] of Object.entries(files)){
    const parts=name.split('/').filter(s=>s&&s!=='.')
    let path=''
    for(const [i,part] of parts.entries()){
      path=path?path+'/'+part:part
      const dir=i<parts.length-1||name.endsWith('/')
      if(result.has(path)&&(!dir||!result.get(path).dir))throw Error('Doublon dans l’archive : '+path)
      result.set(path,dir?{dir:true}:{blob:new Blob([data])})
    }
  }
  if(!result.size)throw Error('Cette archive ne contient aucun fichier utilisable.')
  return result
}
