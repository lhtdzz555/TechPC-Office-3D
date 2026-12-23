import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';

// Recover into a new directory only. Never overwrite an open or existing database.
const [mode,file]=process.argv.slice(2);
if(!file||!['LIVE','SIMULATION'].includes(mode)){
  console.error('node scripts/restore-copy.mjs SIMULATION "backups/ten-file.db"');
  process.exit(1);
}
const source=new DatabaseSync(resolve(file),{readOnly:true});
try{
  source.exec('PRAGMA trusted_schema=OFF');
  const verify=db=>{
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)
      throw Error('Bản sao không qua kiểm tra SQLite.');
    for(const name of ['cases','employees','orders','customers','payroll_records','work_time_config']){
      if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name))throw Error('Thiếu bảng '+name);
    }
  };
  verify(source);
  const base=resolve('recovery');
  mkdirSync(base,{recursive:true});
  const dest=join(mkdtempSync(join(base,'TechPC-')),mode==='LIVE'?'techpc_live.db':'techpc_sim.db');
  await backup(source,dest);
  const recovered=new DatabaseSync(dest,{readOnly:true});
  try{verify(recovered);}finally{recovered.close();}
  console.log('Đã kiểm tra và phục hồi riêng tại '+dest);
  console.log('Dữ liệu hiện hành được giữ nguyên.');
}finally{source.close();}
