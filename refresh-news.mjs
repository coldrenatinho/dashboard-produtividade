import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const SOURCES = [
 {source:'Kubernetes',url:'https://kubernetes.io/feed.xml',host:'kubernetes.io'},
 {source:'Cloudflare',url:'https://blog.cloudflare.com/rss/',host:'blog.cloudflare.com'},
 {source:'AWS',url:'https://aws.amazon.com/blogs/aws/feed/',host:'aws.amazon.com'}
];
const LIMIT=2_500_000;
export function decodeXml(value){
 const decoded=value.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,'$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,k)=>{
   const p=k.startsWith('#x')?Number.parseInt(k.slice(2),16):k.startsWith('#')?Number(k.slice(1)):null;
   if(p!==null)return Number.isInteger(p)&&p>=0&&p<=0x10ffff?String.fromCodePoint(p):'';
   return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[k]??m;
 });
 return decoded.trim();
}
function tag(item,key){return item.match(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+key+'>','i'))?.[1]??'';}
export function parseRss(xml,source,now=new Date()){
 if(typeof xml!=='string'||xml.length>LIMIT||!/<rss(?:\s|>)/i.test(xml))throw new Error('Formato RSS inválido');
 const items=[];
 for(const [,part] of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
  const title=decodeXml(tag(part,'title')).replace(/\s+/g,' ').slice(0,240);
  let link;try{link=new URL(decodeXml(tag(part,'link')))}catch{continue}
  if(link.protocol!=='https:'||link.hostname!==source.host||link.username||link.password)continue;
  const date=new Date(decodeXml(tag(part,'pubDate')));
  if(!title||!Number.isFinite(date.valueOf())||date>now)continue;
  // Only news metadata; never take HTML, descriptions, commands or credentials.
  items.push({title,source:source.source,url:link.href,at:date.toISOString()});
 }
 return items.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,4);
}
async function bodyWithLimit(response){
 const reader=response.body?.getReader();if(!reader)throw new Error('Sem corpo RSS');
 let n=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT)throw new Error('Feed excede limite');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const all=new Uint8Array(n);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder().decode(all);
}
async function getFeed(source){
 const res=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'application/rss+xml, application/xml, text/xml'}});
 if(!res.ok)throw new Error('HTTP '+res.status);
 const items=parseRss(await bodyWithLimit(res),source);if(!items.length)throw new Error('Nenhum item válido');
 return items;
}
export async function refreshNews(out='docs/news.json'){
 const output=await Promise.allSettled(SOURCES.map(getFeed));
 let previous=[];try{previous=JSON.parse(await readFile(out,'utf-8')).items||[]}catch{}
 const fresh=[];
 output.forEach((value,i)=>{
  const name=SOURCES[i].source;
  if(value.status==='fulfilled'){fresh.push(...value.value);console.log(name+': '+value.value.length+' itens')}
  else {fresh.push(...previous.filter(x=>x.source===name));console.warn(name+': indisponível; preservando itens anteriores');}
 });
 if(output.every(value=>value.status==='rejected'))throw new Error('Nenhuma fonte atualizada; arquivo anterior preservado.');
 const items=[...new Map(fresh.map(x=>[x.url,x])).values()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,12);
 const previousItems=previous.slice().sort((a,b)=>b.at.localeCompare(a.at));
 if(JSON.stringify(previousItems)===JSON.stringify(items)){console.log('Sem mudanças nas notícias.');return;}
 await writeFile(out+'.tmp',JSON.stringify({updatedAt:new Date().toISOString(),items},null,2)+'\n','utf-8');await rename(out+'.tmp',out);
 console.log('Geradas '+items.length+' manchetes públicas.');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)refreshNews().catch(err=>{console.error(err.message);process.exitCode=1});

