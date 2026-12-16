type ScoutInvitation = {kind:"link"|"code";value:string} | {kind:"party-help"};
const codePattern=/^[A-HJ-NP-Z2-9]{4}$/;
export function scoutInvitation(href:string,code:string,party:boolean):ScoutInvitation {
 const page=new URL(href);
 const partyCode=page.searchParams.get("party")?.toUpperCase();
 if(party&&(!partyCode||!codePattern.test(partyCode)))return {kind:"party-help"};
 const host=page.hostname.toLowerCase().replace(/^\[|\]$/g,"").replace(/\.$/,"");
 const local=!host||host==="localhost"||host.endsWith(".localhost")||host==="::"||host==="::1"||
   host==="0.0.0.0"||host.startsWith("127.")||/^::ffff:7f[\da-f]{2}:/i.test(host);
 if(local||!["http:","https:"].includes(page.protocol))return {kind:"code",value:partyCode&&party?partyCode:code};
 const link=new URL("/",page.origin);
 if(party)link.searchParams.set("party",partyCode!);
 else {link.searchParams.set("game","scout");link.searchParams.set("room",code)}
 return {kind:"link",value:link.href};
}
