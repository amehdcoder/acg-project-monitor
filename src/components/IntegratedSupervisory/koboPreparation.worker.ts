import { flattenAll, buildDataDictionary, validateDataDictionary } from './koboSchema';
self.onmessage = (event: MessageEvent<{results:any[];survey:any[]}>) => {
  try {
    const flatResults=flattenAll(event.data.results,event.data.survey);
    const columns=buildDataDictionary(flatResults,event.data.survey);
    self.postMessage({flatResults,columns,validation:validateDataDictionary(columns,[])});
  } catch(error) {self.postMessage({error:error instanceof Error?error.message:'Unable to prepare Kobo records'});}
};
