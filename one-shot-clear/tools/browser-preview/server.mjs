// 测试预览服务器：只在 localhost 监听，按请求转换源码模块，不执行 Cocos 构建或生成发布包。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const req=createRequire(import.meta.url),ts=req('typescript'),box=path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js');
const re=/from\s*['"]([^'"]+)['"]/g;
function file(p){const full=path.resolve(root,p);if(!full.startsWith(root+path.sep))throw Error('path');return fs.readFileSync(full);}
const portArg=process.argv.indexOf('--port');
const port=Number(portArg>=0?process.argv[portArg+1]:process.env.PORT||8765);
http.createServer((request,response)=>{
 try{
  const u=new URL(request.url,'http://localhost');
  let body,type='text/javascript; charset=utf-8';
  if(u.pathname==='/'){body=fs.readFileSync(path.join(here,'index.html'));type='text/html; charset=utf-8';}
  else if(u.pathname==='/editor'){body=fs.readFileSync(path.join(here,'editor.html'));type='text/html; charset=utf-8';}
  else if(u.pathname==='/editor.mjs')body=fs.readFileSync(path.join(here,'editor.mjs'));
  else if(u.pathname==='/box2d.umd.js')body=fs.readFileSync(box);
  else if(u.pathname==='/cc-shim.mjs')body=fs.readFileSync(path.join(here,'cc-shim.mjs'));
  else if(u.pathname.startsWith('/runtime/')&&u.pathname.endsWith('.mjs')){
   const src=file('assets/scripts/'+u.pathname.slice(9,-4)+'.ts').toString();
   body=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,experimentalDecorators:true}}).outputText.replace(re,(m,p)=>p==='cc'?"from '/cc-shim.mjs'":p.startsWith('.')?"from '"+p+".mjs'":m);
  }else if(u.pathname.startsWith('/assets/resources/')&&(/\.(json|wav)$/).test(u.pathname)){body=file(u.pathname.slice(1));type=u.pathname.endsWith('.wav')?'audio/wav':'application/json; charset=utf-8';}
  else {response.writeHead(404);response.end('not found');return;}
  response.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});response.end(body);
 }catch(e){response.writeHead(500);response.end(String(e));}
}).listen(port,'127.0.0.1',()=>console.log('DEV ONLY: http://127.0.0.1:'+port));
