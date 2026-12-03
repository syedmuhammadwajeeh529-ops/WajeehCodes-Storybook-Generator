import React,{useEffect} from 'react';
import StartPage from '@/components/story/StartPage';
import StoryWorkspace from '@/components/story/StoryWorkspace';
import SavedStories from '@/components/story/SavedStories';
import useStorybook from '@/components/useStorybook';
import NexusLogin from '@/components/NexusLogin';
import {useNexusAuth} from '@/lib/NexusAuthContext';
function AuthenticatedHome({user,logout}){
 const s=useStorybook();
 useEffect(()=>{s.loadBookshelf();},[]);
 return <div className="min-h-screen bg-[#f4f1e9] text-[#293329]">
  <header className="border-b border-[#dedbd0] bg-[#f9f7f1]/90"><div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
   <button onClick={s.goToStart} aria-label="Story Canvas AI home" className="flex items-center min-w-0"><img src="/story-canvas-logo.svg" alt="Story Canvas AI by Wajeeh Codes" className="h-12 w-auto max-w-[250px]"/></button>
   <div className="flex items-center gap-3"><span className="hidden sm:block text-xs text-[#77748a]">{user?.name||user?.email}</span><button onClick={logout} className="rounded-lg border border-[#d9d3e8] px-3 py-2 text-xs font-semibold text-[#51418b] hover:bg-[#f4f0fb]">Sign out</button></div>
  </div></header>
  <main className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
   {s.view==='start'&&<StartPage onNew={s.startNewStory} onStories={s.goToStories} books={s.bookshelf}/>}
   {s.view==='workspace'&&<StoryWorkspace {...s}/>}
   {s.view==='stories'&&<SavedStories books={s.bookshelf} onBack={s.goToStart} onNew={s.startNewStory} onOpen={s.openBook} onDelete={s.deleteSavedBook}/>}
  </main>
 </div>;
}
export default function Home(){
 const {user,loading,logout}=useNexusAuth();
 if(loading)return <div className="min-h-screen flex items-center justify-center text-sm text-[#77748a]">Checking your Wajeeh Codes account…</div>;
 if(!user)return <div className="min-h-screen bg-[#f4f1e9]"><NexusLogin/></div>;
 return <AuthenticatedHome user={user} logout={logout}/>;
}
