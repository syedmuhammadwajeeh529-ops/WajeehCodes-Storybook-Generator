import React,{useEffect,useRef,useState} from "react";
import {useNexusAuth} from "@/lib/NexusAuthContext";
export default function NexusLogin(){
 const {login,register,signInWithGoogle}=useNexusAuth();
 const [mode,setMode]=useState("login"),[name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const googleRef=useRef(null);
 useEffect(()=>{
  const clientId=import.meta.env.VITE_GOOGLE_CLIENT_ID;if(!clientId)return;
  const render=()=>{if(!window.google?.accounts?.id||!googleRef.current)return;
   window.google.accounts.id.initialize({client_id:clientId,callback:async response=>{setBusy(true);setError("");try{await signInWithGoogle(response.credential);}catch(err){setError(err.message||"Google sign-in failed.");}finally{setBusy(false);}},auto_select:false});
   window.google.accounts.id.renderButton(googleRef.current,{type:"standard",theme:"outline",size:"large",shape:"pill",text:"continue_with",width:300});
  };
  if(window.google?.accounts?.id){render();return;}
  let script=document.getElementById("google-identity-services");
  if(!script){script=document.createElement("script");script.id="google-identity-services";script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;document.head.appendChild(script);}
  script.addEventListener("load",render);return()=>script.removeEventListener("load",render);
 },[signInWithGoogle]);
 const submit=async event=>{event.preventDefault();setBusy(true);setError("");try{if(mode==="register")await register(name,email,password);else await login(email,password);}catch(err){setError(err.message||"Unable to sign in.");}finally{setBusy(false);}};
 return <main className="min-h-[75vh] flex items-center justify-center px-4 py-12"><section className="w-full max-w-md rounded-3xl border border-[#e2deed] bg-[#fffdf8] p-7 sm:p-9 shadow-sm">
  <img src="/story-canvas-logo.svg" alt="Story Canvas AI by Wajeeh Codes" className="h-12 w-auto mx-auto mb-6"/>
  <h1 className="font-serif text-3xl text-center text-[#28304b]">{mode==="login"?"Welcome back":"Create your Wajeeh Codes account"}</h1>
  <p className="text-sm text-center text-[#77748a] mt-2 mb-6">One account for Story Canvas AI and your Wajeeh Codes apps.</p>
  <div className="flex justify-center min-h-10" ref={googleRef}/>
  {!import.meta.env.VITE_GOOGLE_CLIENT_ID&&<p className="text-xs text-center text-[#8c887d] mt-2">Google sign-in appears after the Google Client ID is configured.</p>}
  <div className="flex items-center gap-3 my-5 text-xs text-[#9994a5]"><span className="h-px bg-[#e8e3ed] flex-1"/><span>OR CONTINUE WITH EMAIL</span><span className="h-px bg-[#e8e3ed] flex-1"/></div>
  <form onSubmit={submit} className="space-y-3">
   {mode==="register"&&<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" placeholder="Your name" className="w-full rounded-xl border border-[#dcd7e5] bg-white px-4 py-3 text-sm outline-none focus:border-[#7864bd]"/>}
   <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" placeholder="Email address" className="w-full rounded-xl border border-[#dcd7e5] bg-white px-4 py-3 text-sm outline-none focus:border-[#7864bd]"/>
   <input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={10} maxLength={128} autoComplete={mode==="login"?"current-password":"new-password"} placeholder="Password (10+ characters)" className="w-full rounded-xl border border-[#dcd7e5] bg-white px-4 py-3 text-sm outline-none focus:border-[#7864bd]"/>
   {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
   <button disabled={busy} className="w-full rounded-xl bg-[#51418b] px-4 py-3 text-sm font-semibold text-white hover:bg-[#40336f] disabled:opacity-60">{busy?"Please wait…":mode==="login"?"Sign in":"Create account"}</button>
  </form>
  <p className="text-sm text-center text-[#77748a] mt-5">{mode==="login"?"New to Wajeeh Codes?":"Already have an account?"} <button type="button" onClick={()=>{setMode(mode==="login"?"register":"login");setError("");}} className="font-semibold text-[#51418b] underline underline-offset-2">{mode==="login"?"Create account":"Sign in"}</button></p>
 </section></main>;
}
