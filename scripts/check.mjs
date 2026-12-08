import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let checked=0;
for(const directory of ['src','scripts','tests']){
  for(const name of (await readdir(path.join(root,directory))).sort()){
    if(!/\.(?:m?js)$/.test(name))continue;
    const result=spawnSync(process.execPath,['--check',path.join(root,directory,name)],{stdio:'inherit'});
    if(result.status!==0)process.exit(result.status||1);
    checked++;
  }
}
const server=spawnSync(process.execPath,['--check',path.join(root,'server.mjs')],{stdio:'inherit'});
if(server.status!==0)process.exit(server.status||1);
console.log(`Syntax checked ${checked+1} JavaScript files.`);
