import {registerHooks} from 'node:module'
registerHooks({resolve(s,c,next){try{return next(s,c)}catch(e){if(!s.startsWith('.'))throw e;return next(s.endsWith('.js')?s.slice(0,-3)+'.ts':s+'.ts',c)}}})
await import('../../apps/server/src/main.ts')