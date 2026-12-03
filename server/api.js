import http from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { generateStructured } from "./gemini.js";
import { createBook,getBook,listBooks,updateBook,deleteBook } from "./books.js";
import { generateImage } from "./images.js";
const PORT=Number(process.env.PORT)||3001;
const ALLOWED_ORIGINS=new Set((process.env.CORS_ORIGINS||process.env.CORS_ORIGIN||"http://localhost:5173").split(",").map(v=>v.trim()).filter(Boolean));
const ISSUER=process.env.NEXUS_JWT_ISSUER||"https://nexusgate.wajeehcodes.com";
const AUDIENCE=process.env.NEXUS_JWT_AUDIENCE||"wajeeh-codes-apps";
let databaseUnavailableLogged=false;
function writeJson(res,status,payload){res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(payload));}
function isDatabaseConnectionError(error){if(!error)return false;if(["ECONNREFUSED","ECONNRESET","ETIMEDOUT","PROTOCOL_CONNECTION_LOST"].includes(error.code))return true;return Array.isArray(error.errors)&&error.errors.some(isDatabaseConnectionError);}
async function runDatabaseOperation(operation){const result=await operation();databaseUnavailableLogged=false;return result;}
function verifyNexusToken(req,res){
 const secret=process.env.NEXUS_JWT_SECRET;
 if(!secret||secret.length<32){writeJson(res,503,{error:"Nexus Gate authentication is not configured on this server."});return null;}
 const match=(req.headers.authorization||"").match(/^Bearer\s+(\S+)$/);
 if(!match){writeJson(res,401,{error:"Please sign in with your Wajeeh Codes account."});return null;}
 try{
  const parts=match[1].split(".");if(parts.length!==3)throw Error("Malformed JWT");
  const expected=createHmac("sha256",secret).update(parts[0]+"."+parts[1]).digest();
  const actual=Buffer.from(parts[2],"base64url");
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw Error("Bad signature");
  const claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));
  const audienceOk=Array.isArray(claims.aud)?claims.aud.includes(AUDIENCE):claims.aud===AUDIENCE;
  if(claims.iss!==ISSUER||!audienceOk||!/^\d+$/.test(String(claims.sub||""))||!Number.isFinite(claims.exp)||claims.exp<=Math.floor(Date.now()/1000))throw Error("Bad claims");
  return {userId:String(claims.sub)};
 }catch{writeJson(res,401,{error:"Your Wajeeh Codes session is invalid or expired. Please sign in again."});return null;}
}
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;if(origin&&ALLOWED_ORIGINS.has(origin))res.setHeader("Access-Control-Allow-Origin",origin);
 res.setHeader("Vary","Origin");res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
 if(req.method==="OPTIONS"){res.writeHead(204);res.end();return;}
 if(req.method!=="POST"){writeJson(res,404,{error:"Not found"});return;}
 try{
  let body="";for await(const chunk of req){body+=chunk;if(body.length>2_000_000){writeJson(res,413,{error:"Request body is too large."});return;}}
  const data=body?JSON.parse(body):{};
  if(req.url==="/api/gemini"){if(!data.prompt||!data.schema){writeJson(res,400,{error:"prompt and schema are required"});return;}writeJson(res,200,await generateStructured(data.prompt,data.schema));return;}
  if(req.url==="/api/images"){if(!data.prompt){writeJson(res,400,{error:"prompt is required"});return;}writeJson(res,200,await generateImage(data.prompt));return;}
  const bookRoute=req.url==="/api/books"||req.url.startsWith("/api/books/");
  const auth=bookRoute?verifyNexusToken(req,res):null;if(bookRoute&&!auth)return;
  if(req.url==="/api/books"){if(!data.title){writeJson(res,400,{error:"title is required"});return;}writeJson(res,201,await runDatabaseOperation(()=>createBook(data,auth.userId)));return;}
  if(req.url.startsWith("/api/books/query")){writeJson(res,200,await runDatabaseOperation(()=>listBooks(data.limit,auth.userId)));return;}
  const getMatch=req.url.match(/^\/api\/books\/(\d+)\/get$/);
  if(getMatch){const book=await runDatabaseOperation(()=>getBook(getMatch[1],auth.userId));if(!book){writeJson(res,404,{error:"Book not found"});return;}writeJson(res,200,book);return;}
  const updateMatch=req.url.match(/^\/api\/books\/(\d+)$/);
  if(updateMatch){const book=await runDatabaseOperation(()=>updateBook(updateMatch[1],data,auth.userId));if(!book){writeJson(res,404,{error:"Book not found"});return;}writeJson(res,200,book);return;}
  const deleteMatch=req.url.match(/^\/api\/books\/(\d+)\/delete$/);
  if(deleteMatch){const deleted=await runDatabaseOperation(()=>deleteBook(deleteMatch[1],auth.userId));if(!deleted){writeJson(res,404,{error:"Book not found"});return;}writeJson(res,200,{success:true});return;}
  writeJson(res,404,{error:"Not found"});
 }catch(error){
  if(isDatabaseConnectionError(error)){if(!databaseUnavailableLogged){console.error("MySQL is unavailable. Start MySQL and verify MYSQL_HOST, MYSQL_PORT, and MYSQL_DATABASE in .env.",error);databaseUnavailableLogged=true;}writeJson(res,503,{code:"DATABASE_UNAVAILABLE",error:"The Storybook database is unavailable. Make sure MySQL Server is running and check MYSQL_HOST, MYSQL_PORT, and MYSQL_DATABASE in your .env file."});return;}
  console.error("API error:",error);writeJson(res,500,{error:error?.message||"Server error"});
 }
});
server.listen(PORT,()=>console.log(`Backend running at http://localhost:${PORT}`));
