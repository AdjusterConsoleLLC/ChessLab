import fs from 'node:fs'
import crypto from 'node:crypto'
const files=[],add=(group,url,file,hash,size,zip=false)=>files.push({group,url,file,hash,size,zip})
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const py=fs.readFileSync("build/python.zip")
add("runtime","https://www.python.org/ftp/python/3.13.2/python-3.13.2-embed-amd64.zip","python",sha(py),py.length,true)
for(let i of JSON.parse(fs.readFileSync('build/requirements.json')).install){
 let info=i.download_info
 add("runtime",info.url,"python",info.archive_info.hashes.sha256,+(await fetch(info.url,{method:"HEAD"})).headers.get("content-length"),true)
}
add("llama","https://github.com/ggml-org/llama.cpp/releases/download/b13723/llama-b13723-bin-win-cpu-x64.zip","llama","79af08e3ce39df2de79030790e33036a82304c25cabcf662e769d38e23b8b2b2",55000000,true)
for(let [group,name] of Object.entries({light:"0.6B",balanced:"1.7B",advanced:"4B",expert:"8B"})){
 let repo='unsloth/Qwen3-'+name+'-GGUF',r=await fetch("https://huggingface.co/api/models/"+repo+"?blobs=true").then(r=>r.json())
 let x=r.siblings.find(x=>x.rfilename.toLowerCase().endsWith('q4_k_m.gguf'))
 add(group,"https://huggingface.co/"+repo+"/resolve/"+r.sha+"/"+x.rfilename,group+".gguf",x.lfs.sha256,x.size)
}
async function asset(group,url,file){
 const resp=await fetch(url)
 if(!resp.ok)throw Error(url+' '+resp.status)
 const body=Buffer.from(await resp.arrayBuffer())
 add(group,url,file,sha(body),body.length)
 fs.mkdirSync('build/cache',{recursive:true})
 fs.writeFileSync('build/cache/'+sha(body),body)
}
for(let v of ["en_US-lessac-medium","en_US-ryan-medium","en_GB-alba-medium","en_GB-alan-medium"]){
 const [lang,name]=v.split('-')
 for(let ext of ['.onnx','.onnx.json'])await asset("voice","https://huggingface.co/rhasspy/piper-voices/resolve/main/en/"+lang+"/"+name+"/medium/"+v+ext,"voice/"+v+ext)
 console.log(v)
}
for(let file of ['config.json','model.bin','tokenizer.json','vocabulary.txt'])await asset("microphone","https://huggingface.co/Systran/faster-whisper-base.en/resolve/main/"+file,"whisper-base.en/"+file)
fs.writeFileSync("components.json",JSON.stringify(files,null,2))
