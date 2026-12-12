import { flattenAll, buildDataDictionary, validateDataDictionary, type KoboColumn } from './koboSchema';
export async function prepareKoboRecords(results:any[],survey:any[]):Promise<{flatResults:Record<string,unknown>[];columns:KoboColumn[];validation:ReturnType<typeof validateDataDictionary>}> {
  if (results.length >= 500 && typeof Worker !== 'undefined') {
    try {
      return await new Promise((resolve,reject)=>{
        const worker=new Worker(new URL('./koboPreparation.worker.ts',import.meta.url),{type:'module'});
        worker.onmessage=e=>{worker.terminate();if(e.data.error)reject(new Error(e.data.error));else resolve(e.data);};
        worker.onerror=e=>{e.preventDefault();worker.terminate();reject(new Error('Worker unavailable'));};
        try {worker.postMessage({results,survey});} catch(error) {worker.terminate();reject(error);}
      });
    } catch { /* Older field devices still get a yielding fallback. */ }
  }
  const flatResults:Record<string,unknown>[]=[];
  for(let start=0;start<results.length;start+=50){
    if(start)await new Promise(resolve=>setTimeout(resolve,0));
    for(const row of flattenAll(results.slice(start,start+50),survey))flatResults.push(row);
  }
  const columns=buildDataDictionary(flatResults,survey);
  return {flatResults,columns,validation:validateDataDictionary(columns,[])};
}
