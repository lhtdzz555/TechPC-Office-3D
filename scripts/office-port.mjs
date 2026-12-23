import {createServer} from 'node:net';
import {setTimeout as wait} from 'node:timers/promises';

const host='127.0.0.1';
async function healthy(port) {
  try {
    const r=await fetch('http://'+host+':'+port+'/api/health',{redirect:'error',signal:AbortSignal.timeout(950)});
    if (!r.ok) return false;
    const x=await r.json();
    return x.ok && x.service==='TechPC Autonomous Enterprise API' && x.version==='4.1.0';
  } catch {return false;}
}
async function free(port){
  return new Promise(resolve=>{
    const server=createServer();
    server.once('error',()=>resolve(false));
    server.listen(port,host,()=>server.close(()=>resolve(true)));
  });
}
export async function choosePort(ports=[5371,5373,5374,5375]){
  let available;
  for (const port of ports){
    if(await free(port)) available??=port;
    else if(await healthy(port)) return {port,action:'USE'};
  }
  if(!available)throw Error('Khong con cong trong.');
  return {port:available,action:'START'};
}
if(process.argv[2]==='choose'){
  const {port,action}=await choosePort();
  console.log(port,action);
}
if(process.argv[2]==='ready'){
  const port=Number(process.argv[3]);
  let ok=false;
  for(let i=0;i<32;i++){
    if(await healthy(port)){ok=true;break;}
    await wait(350);
  }
  if(!ok)process.exitCode=1;
}
