import {mkdtemp,mkdir,readdir,copyFile,rm,realpath,lstat} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {buildOffline} from './export-offline.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'dist');
const staging=await mkdtemp(path.join(tmpdir(),'little-wilds-build-'));
try{
  const build=await buildOffline(staging);
  await mkdir(output,{recursive:true});
  if((await lstat(output)).isSymbolicLink()||await realpath(output)!==output)throw new Error('Build output must be a real dist directory inside the project');
  // Overwrite only known generated files. Never recursively delete a user's
  // existing directory just to repeat a build.
  for(const file of await readdir(staging))await copyFile(path.join(staging,file),path.join(output,file));
  console.log(JSON.stringify({entry:'dist/index.html',bytes:build.bytes,sha256:build.sha256,modules:build.moduleCount},null,2));
}finally{
  await rm(staging,{recursive:true,force:true});
}
