// Slow the private recording server's clock while the browser renders offline.
const wall=Date.now,start=wall()
Date.now=()=>start+Math.floor((wall()-start)/60)
