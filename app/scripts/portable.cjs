const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
delete process.env.ELECTRON_RUN_AS_NODE;
const mode=process.argv[2], base=path.join(process.env.LOCALAPPDATA,'CaboCantaritos-Pruebas');
const logs=path.join(base,'Registros'), stamp=new Date().toISOString().replace(/[:.]/g,'-');
fs.mkdirSync(logs,{recursive:true});
const file=path.join(logs,stamp+'-'+mode+'.log');
const log=(...a)=>{console.log(...a);fs.appendFileSync(file,new Date().toISOString()+' '+a.join(' ')+'\n')};
const show=p=>spawnSync('explorer.exe',[p],{windowsHide:true});
process.on('uncaughtException',e=>{try{log('ERROR',e.stack)}catch{console.error(e)}process.exitCode=1});
log('Cabo | piloto 1.2 | Windows',os.release(),process.arch,'| modo',mode);
if(mode==='soporte'){
 const zip=path.join(base,'Diagnostico-'+stamp+'.zip');
 const r=spawnSync(path.join(process.env.SystemRoot,'System32','tar.exe'),['-a','-cf',zip,'-C',base,'Registros'],{stdio:'inherit',windowsHide:true});
 if(r.status!==0){show(logs);throw Error('No se pudo crear ZIP. Comprime la carpeta Registros manualmente.')}
 console.log('Comparte este archivo con soporte:',zip);
 show(base);
}else{
 if(!['app','simular','papel','detectar'].includes(mode))throw Error('Modo no reconocido');
 const report=path.join(base,'Resultado-'+stamp+'.html');
 const env={...process.env,CABO_SESSION_LOG:file,CABO_DATA_DIR:path.join(base,'Datos'),CABO_BACKUP_DIR:path.join(base,'Respaldos'),CABO_PRINTER:'fake',CABO_TEST_REPORT:report,CABO_PRINTER_FALLA:'',CABO_PRINTER_LENTO:''};
 const args=mode==='app'?['.']:mode==='detectar'?['scripts/print-ten.js','--detectar']:['scripts/ten-tickets.js',...(mode==='papel'?['--papel']:[])];
 const nodeMode=mode==='simular'||mode==='papel';
 if(nodeMode)env.ELECTRON_RUN_AS_NODE='1';
 console.log('Registro:',file);
 if(nodeMode) console.log('Espera sin tocar la ventana mientras se generan las diez comandas.');
 const fd=fs.openSync(file,'a');
 const result=spawnSync(process.execPath,args,{env,stdio:['ignore',fd,fd],windowsHide:true,timeout:mode==='app'?0:240000});
 fs.closeSync(fd);
 log('Fin',result.status,result.error?.message||'',result.signal||'');
 if(mode!=='app'||result.status!==0)console.log(fs.readFileSync(file,'utf8').slice(-3000));
 if(result.status!==0)throw Error('Prueba incompleta. Revisa el papel y la cola antes de repetir. Usa la opción de diagnóstico.');
 if(nodeMode){if(!fs.existsSync(report))throw Error('Falta el resultado de prueba');console.log('Vista previa:',report);show(report)}
}
