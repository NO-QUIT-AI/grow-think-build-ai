import {createFileRoute} from "@tanstack/react-router";import {userFromRequest} from "@/lib/auth-user.server";
export const Route=createFileRoute("/api/noquit-keys")({server:{handlers:{POST:async({request})=>{
 const user=await userFromRequest(request);if(!user)return new Response("Login karo pehle",{status:401});
 const body=await request.json().catch(()=>null) as any;const m=await import("@/lib/noquit-api.server");
 try{
  if(body?.action==="create")return Response.json(await m.createNoquitKey(user.id,String(body.name??"")));
  if(body?.action==="revoke")return Response.json(await m.revokeNoquitKey(user.id,String(body.id??"")));
  return Response.json({keys:await m.listNoquitKeys(user.id)});
 }catch(e){return new Response(e instanceof Error?e.message:"Ruk gaya",{status:400})}
}}}});
