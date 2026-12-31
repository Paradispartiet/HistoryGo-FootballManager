import {readPortablePromiseModel} from "./football-manager-portable-model.js";
import {BUNDLED_MODEL_JSON} from "./football-manager-bundled-weights.js";

// Fail closed: a malformed bundle cannot block game startup.
export function loadBundledPromiseModel(){
  try{return readPortablePromiseModel(BUNDLED_MODEL_JSON);}
  catch{return null;}
}
