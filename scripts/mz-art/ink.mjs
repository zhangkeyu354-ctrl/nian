import {E,R} from './pen.mjs'
// 一行一件。a/b/c 套色加外轮廓；k/w 墨块与留白；s/d/l 主线、细线与纸线。
// e 椭圆，r 圆角矩形，其他坐标沿用画笔的绝对路径。
export function ink(lines){
 return Object.fromEntries(lines.trim().split(/\n/).map(row=>{
 const [name,...strokes]=row.trim().split('|')
 return [name,strokes.flatMap(op=>{
 const [type,shape]=op, values=op.slice(2).split(' ').map(Number)
 const path=shape==='e'?E(...values):shape==='r'?R(...values):'M'+op.slice(1)
 if(/NaN|undefined/.test(path))throw Error(name)
 return 'abc'.includes(type)?[['f',type,path],['s',path]]:type==='d'?[['s',path,6]]:[[type,path]]
 })]
 }))
}
