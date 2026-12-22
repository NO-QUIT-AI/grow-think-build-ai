import { createFileRoute } from "@tanstack/react-router";
import { parseSiteEvent } from "@/lib/site-inbox";
const hits=new Map<string,{n:number;reset:number}>();
function allow(key:string){const now=Date.now();const h=hits.get(key);if(!h||h.reset<now){hits.set(key,{n:1,reset:now+3600000});return true}return ++h.n<=120}
const cors={"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"content-type"};
export const Route=createFileRoute("/api/public/site-events")({server:{handlers:{
 OPTIONS:async()=>new Response(null,{headers:cors}),
 POST:async({request})=>{
  const ip=request.headers.get("cf-connecting-ip")??request.headers.get("x-forwarded-for")?.split(",")[0]??"unknown";
  if(!allow(ip))return Response.json({ok:false},{status:429,headers:cors});
  const event=parseSiteEvent(await request.json().catch(()=>null));
  if(!event)return Response.json({ok:false},{status:400,headers:cors});
  try{
   const {supabaseAdmin:admin}=await import("@/integrations/supabase/client.server");
   const db=admin as unknown as {from:(t:string)=>any}; // eslint-disable-line @typescript-eslint/no-explicit-any
   const {data:site,error:siteError}=await db.from("memories").select("id,user_id,subdomain").eq("subdomain",event.subdomain).maybeSingle();
   if(siteError)return Response.json({ok:false},{status:500,headers:cors});
   if(!site)return Response.json({ok:false},{status:404,headers:cors});
   // Surface insert failures instead of silently losing orders: the visitor
   // script ignores the response, but a live test can see ok:false.
   if(event.kind==="form"){const {error:formError}=await db.from("site_form_submissions").insert({owner_id:site.user_id,memory_id:site.id,subdomain:event.subdomain,fields:event.fields});if(formError)return Response.json({ok:false},{status:500,headers:cors})}
   await db.from("site_analytics_events").insert({owner_id:site.user_id,memory_id:site.id,subdomain:event.subdomain,kind:event.kind,path:event.path});
  }catch{/* migration pending: never break visitor site */}
  return Response.json({ok:true},{headers:cors});
 }}}});
