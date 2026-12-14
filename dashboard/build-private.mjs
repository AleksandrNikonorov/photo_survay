// Собрать автономные файлы Apps Script без сторонних зависимостей.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=path=>readFileSync(resolve(root,path),'utf8');
const out=resolve(root,'work/private');
mkdirSync(out,{recursive:true});
const assets={};
for(const name of ['set_a','set_b','set_c','set_d','set_e','set_f']) {
  assets[name]=Array.from({length:9},(_,i)=>{
    const data=readFileSync(resolve(process.argv[2]||resolve(root,'photos'),name,(i+1)+'.jpg'));
    return 'data:image/jpeg;base64,'+data.toString('base64');
  });
}
const html=read('dashboard.html')
  .replace('<link rel="stylesheet" href="dashboard/style.css">',()=>'<style>'+read('dashboard/style.css')+'</style>')
  .replace(/<script src="(dashboard\/\w+\.js)"><\/script>/g,(_,path)=>'<script>'+read(path)+'</script>')
  .replace("const image = (n,set=shownSet) => './photos/'+set+'/'+n+'.jpg';",()=> 'const assets='+JSON.stringify(assets)+'; const image=(n,set=shownSet)=>assets[set][n-1];');
if(html.includes('./photos/') || html.includes('src="dashboard/')) throw new Error('Не все ресурсы встроены');
writeFileSync(resolve(out,'Dashboard.html'),html);
writeFileSync(resolve(out,'Code.gs'),read('dashboard/model.js')+'\n'+read('dashboard/private.gs'));
console.log(out);
