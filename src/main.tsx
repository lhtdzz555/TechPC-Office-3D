import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

function mount(){
  ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

}
// Local installations may keep a previous Node process alive after a rebuild.
async function start(){
  if(['5371','5373','5374','5375'].includes(location.port) && ['127.0.0.1','localhost'].includes(location.hostname)){
    const health=await fetch('/api/health',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
    if(health?.service==='TechPC Autonomous Enterprise API' && health.version!=='4.1.0'){
      const node=document.getElementById('root')!;
      node.style.cssText='padding:10vh 10vw;font:600 18px system-ui;color:#1d4ed8';
      node.append('Máy chủ cổng '+location.port+' đang dùng bản '+health.version+'. Mở CHAY-TECHPC.cmd để vào đúng bản 4.1.0. ');
      for(const port of ['5373','5371','5374','5375']){
        if(port===location.port)continue;
        const base='http://127.0.0.1:'+port;
        const current=await fetch(base+'/api/health',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(900)}).then(r=>r.json()).catch(()=>null);
        if(!current?.ok||current.service!==health.service||current.version!=='4.1.0')continue;
        const link=document.createElement('a');
        link.href=base+location.pathname;
        link.textContent='Mở TechPC 4.1.0 →';
        node.append(link);break;
      }
      return;
    }
  }
  mount();
}
void start();
