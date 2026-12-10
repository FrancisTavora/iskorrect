// Web Worker for the optional on-device AI. Only started by js/ai.js when the
// user turns AI on; it loads WebLLM so the model runs off the main thread.
import { WEBLLM_URL } from './ai.js';

const lib = import(WEBLLM_URL);
let handler = null;
const queue = [];
lib.then((m) => {
  handler = new m.WebWorkerMLCEngineHandler();
  for (const msg of queue.splice(0)) handler.onmessage(msg);
}).catch(() => { /* the page's own import fails first and shows the error */ });

self.onmessage = (msg) => { if (handler) handler.onmessage(msg); else queue.push(msg); };
