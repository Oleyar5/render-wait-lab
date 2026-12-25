import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { dirname,resolve,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTargets,refuseExisting,fixtureServer,browserRun,newPage,cli,finish } from './support.mjs';
const root=dirname(fileURLToPath(import.meta.url));
export function validate(config){
 const targets=validateTargets(config.targets);
 if(typeof config.item_selector!=='string'||!config.item_selector.trim()||typeof config.ready_attribute_selector!=='string'||!config.ready_attribute_selector.trim())throw new Error('Observation selectors are required.');
 if(!Array.isArray(config.strategies)||config.strategies.length<1||config.strategies.length>5)throw new Error('Use one to five strategies.');
 if(new Set(config.strategies.map(s=>s.name)).size!==config.strategies.length)throw new Error('Strategy names must differ.');
 for(const strategy of config.strategies){
   if(typeof strategy.name!=='string'||!strategy.name)throw new Error('Each strategy needs a name.');
   if(strategy.type==='fixed'){if(!Number.isInteger(strategy.milliseconds)||strategy.milliseconds<0||strategy.milliseconds>3000)throw new Error('Invalid fixed wait.');}
   else if(strategy.type==='selector'){if(typeof strategy.selector!=='string'||!strategy.selector.trim()||!Number.isInteger(strategy.timeout_ms)||strategy.timeout_ms<50||strategy.timeout_ms>5000)throw new Error('Invalid selector wait.');}
   else throw new Error('Unknown strategy type.');
 }return {...config,targets};
}
export async function observe(page,strategy,config){
 let wait_outcome='fixed_delay_elapsed';
 try{if(strategy.type==='fixed')await page.waitForTimeout(strategy.milliseconds);else{await page.locator(strategy.selector).first().waitFor({state:'visible',timeout:strategy.timeout_ms});wait_outcome='selector_visible';}}
 catch{wait_outcome='wait_failed';}
 const count=await page.locator(config.item_selector).count();const ready_count=await page.locator(config.ready_attribute_selector).count();
 return {strategy:strategy.name,type:strategy.type,wait_outcome,observed_items:count,ready_marker_present:ready_count>0};
}
export async function execute({mode,out,configPath}){
 await refuseExisting(out);let server;let config=validate(JSON.parse(await readFile(configPath||join(root,'config.json'),'utf8')));
 await mkdir(dirname(out),{recursive:true});await mkdir(out);
 if(mode==='demo'){server=await fixtureServer(root);config.targets=[server.origin+'/fixture'];}
 try{
 const {output,lifecycle}=await browserRun({mode,out,task:async browser=>{
   const rows=[];
   for(const url of config.targets)for(const strategy of config.strategies){
     const {context,page}=await newPage(browser,{},server?.origin);
     try{
       const response=await page.goto(url,{waitUntil:'domcontentloaded'});
       if(!response||!response.ok())throw new Error('Unsuccessful target status.');
       rows.push({source_url:url,http_status:response.status(),...await observe(page,strategy,config)});
     }finally{await context.close();}
   }return rows;
 }});
 const report={mode,observations:output,summary:{observations:output.length,ready_observations:output.filter(r=>r.ready_marker_present).length,wait_failures:output.filter(r=>r.wait_outcome==='wait_failed').length},lifecycle,scope:'One observation after each strategy on a fresh context. Item/marker observations are fixture-specific and do not establish complete rendering or performance.'};
 await finish(out,report);
 await writeFile(join(out,'report.md'),'# Render wait observations\n\nMode: '+mode+'.\n\n| Strategy | Wait outcome | Items | Ready marker |\n|---|---|---|---|\n'+output.map(r=>'| '+r.strategy.replaceAll('|','\\|')+' | '+r.wait_outcome+' | '+r.observed_items+' | '+r.ready_marker_present+' |').join('\n')+'\n\nThese are controlled fixture observations, not a service benchmark or universal waiting prescription.\n');return report;
 }finally{if(server)await server.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=cli(process.argv.slice(2));const result=await execute({...args,configPath:args.config});console.log(JSON.stringify(result.summary));process.exitCode=args.mode==='demo'?0:(result.lifecycle.session_stop!=='confirmed_ended'?1:result.summary.wait_failures?2:0);}catch{console.error('Run failed; inspect lifecycle.json if present.');process.exitCode=1;}
}
