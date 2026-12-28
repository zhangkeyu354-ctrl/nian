import React from "react"
export const coat=["#fff9e5","#3597ff","#43c887","#ffdb28","#ff692d"]
const shade=["#c4b5bf","#2455b5","#007e67","#e59b06","#c73831"]
const ink="#321831"
const heads=[
"M55 39Q68 39 64 14L57 6Q65 4 70 10Q81 3 90 15Q104 14 100 25Q97 33 79 27Q85 52 59 55",
"M52 40Q86 41 68 20L62 12L73 14Q80 7 91 18Q103 19 101 31Q96 40 85 32Q89 54 55 55",
"M55 38Q70 35 65 11L62 2L73 8Q89 2 91 13Q104 12 100 22Q97 28 80 23Q84 54 56 53",
"M58 37Q72 39 67 24L57 16Q64 11 74 16Q84 9 91 20Q106 23 99 35Q93 42 84 34Q85 55 58 56",
"M57 39Q77 41 72 14L64 8L75 9Q84 4 91 12L101 14Q105 24 96 28L85 26Q91 51 55 54"]
export function Star({c}:{c:number}){
 const color=coat[c],low=shade[c],y=[16,22,13,23,15][c]
 return <g fill={color}>
 <path fill={low} d="M23 44L38 46L33 66H38Q42 66 42 70H25ZM52 43H65L60 66H64Q68 66 68 70H53Z"/>
 <path d={["M15 43Q2 42 8 31","M17 42Q1 46 6 55","M16 43Q2 44 5 34","M16 43Q1 41 4 50","M15 42Q8 44 4 32"][c]} stroke={color} fill="none" strokeWidth="4"/>
 <path d={c===3?"M30 34H57Q72 34 71 48C70 64 18 65 13 49Q9 36 30 34":c===2?"M12 46L21 34H58L72 45L63 54H18Z":"M13 47Q12 34 25 34H58Q71 36 70 47Q67 59 35 57Q13 59 13 47"}/>
 <path d={c===1?"M19 46H29L19 65Q24 65 24 70H10ZM49 50H60L73 65Q79 65 79 70H65Z":"M16 45H28L21 65Q28 65 28 70H12ZM45 49H58L54 65Q61 65 61 70H46Z"}/>
 <path d={heads[c]}/>
 <path d="M23 34H60L56 51L40 57L25 51Z" fill={ink}/>
 <g fill={color}>{[
 <path d="M27 38H56L50 44L44 39L38 47Z"/>,
 <path d="M27 37H34V49H27ZM39 37H45V52H39ZM50 37H55V48H50Z"/>,
 <path d="M41 36L52 44L41 52L30 44Z"/>,
 <g><circle cx="34" cy="42" r="4"/><circle cx="48" cy="42" r="4"/><circle cx="41" cy="49" r="3"/></g>,
 <path d="M26 37L34 45L41 37L49 45L57 37L54 46L49 51L41 44L34 51L27 45Z"/>
 ][c]}</g>
 <g transform={`translate(80 ${y})`} fill={ink}>
 <circle cx="16" cy="2" r="1.6"/>
 {c===0?<><path d="M-7 0Q0 5 5 0Q0 10 -7 0M-6 -4L2 -6L3 -4Z"/><path d="M6 7Q15 6 20 5L17 8Z"/></>:c===1?<><path d="M-10 -3H11L6 5H-4Z"/><path fill="white" d="M-6 -2H-3L-6 2Z"/><path d="M5 6H20Q12 13 5 6"/></>:c===2?<><circle fill="white" cx="0" cy="0" r="6"/><circle cx="2" r="3.5"/><ellipse cx="13" cy="9" rx="4" ry="3"/><path d="M-7 -5L-4 -10L3 -8Z"/></>:c===3?<><path d="M-7 1Q0 -9 6 1Q0 -3 -7 1M4 4L19 7Q9 18 4 4"/><path d="M7 5L12 6V10H9Z" fill="white"/></>:<><circle fill="white" r="5"/><circle cx="2" r="3"/><path d="M-8 -9L7 -1L-6 -3ZM5 9Q9 4 18 8Z"/></>}
 </g>
 {c===0&&<path fill="#ff4973" d="M66 9L54 0L51 9L66 12L54 18L51 12Z"/>}
 {c===4&&<path fill="#b62037" d="M74 10L67 1L78 5L82 0L87 8Z"/>}
 {c===2&&<path d="M73 27L55 22L60 30L53 33L72 31Z" fill="#ffa7be"/>}
 </g>
}
export function Die({c,n}:{c:number,n:number}){
 return <svg viewBox="0 0 36 36" aria-hidden><path fill={ink} d="M1 2H35V35H1Z"/><path fill={coat[c]} d="M2 1H34V31H2Z"/>
 {(n===1?[0]:n===2?[-1,1]:n===3?[-1,0,1]:[]).map(d=><circle key={d} cx={18+d*8} cy={16-d*8} r="3.8" fill={ink}/>)}
 {!n&&<path fill={shade[c]} d="M7 24L18 7L29 24Z"/>}</svg>
}
export function Machine(){
 return <svg viewBox="0 0 180 144" aria-hidden>
 <path fill={ink} d="M2 127L72 30H108L178 127L153 139H25Z"/>
 <path fill="#ffbf38" d="M9 124L73 34H106L136 124Z"/>
 <path fill="#eb572f" d="M106 34L171 124H135Z"/>
 <path fill="#fb8340" d="M24 103H129L135 120H13ZM56 57H114L117 66H50Z"/>
 <path fill={ink} d="M46 81Q30 59 62 66L89 74L116 61L124 82L95 98L70 94Z"/>
 <path fill="#fff6db" d="M49 69L81 78Q64 100 49 69M92 78L115 66Q116 91 92 78"/>
 <path fill={ink} d="M61 72H71V82H61ZM98 72H108V80H98ZM83 86Q61 77 55 90Q49 99 34 90Q44 116 83 96Q113 111 133 89Q114 98 105 86Q96 79 83 86"/>
 <path fill="#fff4d2" d="M69 102H100Q85 121 69 102"/>
 <path className="ct-cap" fill="#ffde52" stroke={ink} strokeWidth="4" d="M65 33L89 2L114 33Z"/>
 </svg>
}
