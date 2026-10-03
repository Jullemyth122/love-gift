"use client";
import { useState } from 'react';
import { Heart, Gift, RotateCcw, Sparkles } from 'lucide-react';
import GiftScene from '@/components/gift-scene';
import type { GiftData } from '@/lib/gift';
export default function GiftReveal({data,motion}:{data:GiftData;motion:boolean}){
 const [opened,setOpened]=useState(false);
 return <div className={`reveal ${opened?'is-open':''}`}>
 {!opened?<div className="sealed-gift"><p className="eyebrow">SOMEONE IS THINKING OF YOU</p><div className="seal-icon"><Gift size={54}/></div><h2>{data.to}, this is for you.</h2><p>A little happiness, wrapped with love by {data.from}.</p><button className="primary-button" onClick={()=>setOpened(true)}><Sparkles size={18}/> Open your surprise</button><span className="fine-print">Take a breath. This moment is yours.</span></div>:<><div className="reveal-scene"><GiftScene gift={data.gift} motion={motion}/></div><p className="eyebrow">{data.mood.toUpperCase()}</p><h2>For you, {data.to}.</h2><p className="revealed-message">{data.message}</p><p className="signature">With love, {data.from} <Heart size={17}/></p><button className="text-button" onClick={()=>setOpened(false)}><RotateCcw size={14}/> Experience it again</button></>}
 </div>;
}
