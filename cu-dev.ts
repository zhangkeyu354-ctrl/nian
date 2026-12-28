import base from "./apps/web/vite.config.ts"
export default {...base,server:{...base.server,port:3815,proxy:{"/socket.io":{target:"http://127.0.0.1:3814",ws:true},"/api":"http://127.0.0.1:3814"}}}
