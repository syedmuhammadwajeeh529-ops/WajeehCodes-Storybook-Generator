import React,{createContext,useCallback,useContext,useEffect,useMemo,useState} from "react";
const AuthContext=createContext(null);
const API=(import.meta.env.VITE_NEXUS_AUTH_API_URL||"http://localhost:4000").replace(/\/+$/,"");
const KEY="nexus_gate_access_token";
async function request(path,body){
 const response=await fetch(`${API}/api/auth/${path}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(payload.error||"Nexus Gate could not complete sign-in.");
 return payload;
}
export function NexusAuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{
  const token=localStorage.getItem(KEY);if(!token){setLoading(false);return;}
  fetch(`${API}/api/auth/me`,{headers:{Authorization:`Bearer ${token}`}})
   .then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||"Session expired");setUser(data.user||null);})
   .catch(()=>{localStorage.removeItem(KEY);setUser(null);}).finally(()=>setLoading(false));
 },[]);
 const accept=useCallback(result=>{if(!result?.accessToken||!result?.user)throw Error("Nexus Gate returned an incomplete sign-in response.");localStorage.setItem(KEY,result.accessToken);setUser(result.user);return result.user;},[]);
 const value=useMemo(()=>({user,loading,login:async(email,password)=>accept(await request("login",{email,password})),register:async(name,email,password)=>accept(await request("register",{name,email,password})),signInWithGoogle:async credential=>accept(await request("google",{credential})),logout:()=>{localStorage.removeItem(KEY);setUser(null);}}),[user,loading]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useNexusAuth(){const value=useContext(AuthContext);if(!value)throw Error("useNexusAuth must be used inside NexusAuthProvider");return value;}
