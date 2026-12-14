import { useAuth } from "@/_core/hooks/useAuth";
import { cn } from "@/lib/utils";
import { BarChart3, Box, ChevronLeft, ChevronRight, Clock, Code2, FileText, Home, LineChart, LogOut, Package, PackageCheck, Plug, Receipt, RefreshCw, ShoppingBag, Star, Tag, Truck, Users, Menu, MessageCircle, MessageSquare, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { modulosVisiveisParaUsuario } from "@/lib/modulos"; import SmithFloating from "@/components/SmithFloating";
interface NavItem{href:string;label:string;icon:typeof Home;adminOnly?:boolean;modulo?:string;}
const navGroups:{section:string;items:NavItem[]}[]=[
{section:"Operação",items:[{href:"/dashboard",label:"Dashboard",icon:Home,modulo:"dashboard"},{href:"/etiquetas",label:"Etiquetas",icon:Tag,modulo:"etiquetas"},{href:"/expedicao",label:"Expedição",icon:Truck,modulo:"expedicao"},{href:"/atendimento",label:"Atendimento",icon:MessageSquare,modulo:"atendimento"},{href:"/produtos",label:"Produtos",icon:Box,modulo:"produtos"},{href:"/estoque",label:"Estoque",icon:PackageCheck,modulo:"estoque"},{href:"/recompras",label:"Recompras",icon:RefreshCw,modulo:"recompras"}]},
{section:"Financeiro",items:[{href:"/analise",label:"Análise & Insights",icon:LineChart,adminOnly:true},{href:"/financeiro",label:"Financeiro",icon:Wallet,adminOnly:true},{href:"/pagamentos",label:"Folha de Pagamento",icon:Package,adminOnly:true},{href:"/notas-fiscais",label:"Notas Fiscais",icon:Receipt,adminOnly:true}]},
{section:"Plataforma",items:[{href:"/integracoes",label:"Integrações",icon:Plug,adminOnly:true},{href:"/reputacao",label:"Reputação",icon:Star,adminOnly:true},{href:"/api",label:"API",icon:Code2,adminOnly:true}]},
{section:"Equipa",items:[{href:"/ponto",label:"Meu Ponto",icon:Clock,modulo:"ponto"},{href:"/chat",label:"Chat da Equipa",icon:MessageCircle,modulo:"chat"},{href:"/ponto-admin",label:"Ponto (Admin)",icon:BarChart3,adminOnly:true},{href:"/usuarios",label:"Usuários",icon:Users,adminOnly:true}]},
{section:"Cadastros",items:[{href:"/fornecedores",label:"Fornecedores",icon:ShoppingBag,modulo:"fornecedores"},{href:"/recibos",label:"Recibos",icon:FileText,modulo:"recibos"}]}];
interface TorresLayoutProps{children:React.ReactNode;title?:string;subtitle?:string;}
export default function TorresLayout({children,title,subtitle}:TorresLayoutProps){
 const [collapsed,setCollapsed]=useState(false);const [mobileOpen,setMobileOpen]=useState(false);const [location]=useLocation();
 const {user,isAuthenticated,loading}=useAuth();
 const logoutMutation=trpc.auth.logout.useMutation({onSuccess:()=>{window.location.href="/login";}});
 const [agora,setAgora]=useState(new Date());
 useEffect(()=>{const t=setInterval(()=>setAgora(new Date()),30000);return()=>clearInterval(t);},[]);
 const relogio=agora.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
 if(loading)return(<div className="flex h-screen items-center justify-center bg-[#faf6ec]"><div className="flex flex-col items-center gap-4"><div className="w-12 h-12 rounded-full border-2 border-[#e8a33d] border-t-transparent animate-spin"/><p className="text-sm font-medium text-[#8a8271]">Carregando...</p></div></div>);
 if(!isAuthenticated){window.location.href="/login";return null;}
 const initials=user?.name?.split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase()??"TC";
 const modulosVisiveis=modulosVisiveisParaUsuario(user);
 return(<div className="flex h-screen bg-[#faf6ec] overflow-hidden">
 {mobileOpen&&<div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={()=>setMobileOpen(false)}/>}
 <aside className={cn("fixed lg:relative z-50 flex flex-col h-full bg-white border-r border-[#e9e2cf] shadow-[4px_0_24px_rgba(23,21,15,.04)] transition-all duration-300",collapsed?"w-[76px]":"w-64",mobileOpen?"translate-x-0":"-translate-x-full lg:translate-x-0")}>
 <div className={cn("flex items-center border-b border-[#f1ead8] px-4 py-5",collapsed?"justify-center":"justify-between")}>
 {!collapsed&&(<div className="flex items-center gap-3 min-w-0"><img src="/logo-torres-concept.png" alt="Torres Concept" className="w-10 h-10 rounded-xl object-contain bg-[#faf5e9] ring-1 ring-[#e9e2cf] p-1 shrink-0"/><div className="min-w-0"><p className="text-[15px] font-black tracking-tight text-[#17150f] truncate">Torres Concept</p><p className="text-[9px] font-extrabold text-[#c56f14] uppercase tracking-[.22em]">Beauty & Beyond</p></div></div>)}
 {collapsed&&<img src="/logo-torres-concept.png" alt="TC" className="w-10 h-10 rounded-xl object-contain bg-[#faf5e9] ring-1 ring-[#e9e2cf] p-1"/>}
 <button onClick={()=>setCollapsed(!collapsed)} className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg text-[#b3aa95] hover:text-[#c56f14] hover:bg-[#fff7ea] shrink-0">{collapsed?<ChevronRight size={15}/>:<ChevronLeft size={15}/>}</button></div>
 <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">{navGroups.map(group=>{const items=group.items.filter(item=>{if(item.adminOnly)return user?.role==="admin";if(item.modulo)return modulosVisiveis.includes(item.modulo);return true;});if(!items.length)return null;return(<div key={group.section} className="space-y-1">{!collapsed&&<p className="px-3 mb-1.5 text-[10px] font-extrabold text-[#b3aa95] uppercase tracking-[.18em]">{group.section}</p>}{items.map(item=>{const Icon=item.icon;const active=location===item.href||(item.href!=="/dashboard"&&location.startsWith(item.href));return(<Link key={item.href} href={item.href} onClick={()=>setMobileOpen(false)} className={cn("flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-semibold transition-all",active?"bg-gradient-to-r from-[#f6bd5c] to-[#e8a33d] text-[#17150f] shadow-[0_8px_18px_rgba(232,163,61,.35)]":"text-[#6b6552] hover:text-[#17150f] hover:bg-[#faf3e0]",collapsed&&"justify-center px-2")} title={collapsed?item.label:undefined}><Icon size={18} className={cn("shrink-0",active?"text-[#17150f]":"text-[#c56f14]")}/>{!collapsed&&<span className="truncate">{item.label}</span>}</Link>);})}</div>);})}</nav>
 <div className={cn("border-t border-[#f1ead8] p-3 bg-[#fffdf8]",collapsed&&"flex justify-center")}>{!collapsed?(<div className="flex items-center gap-3"><div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#f6bd5c] to-[#dd7f1d] flex items-center justify-center shrink-0"><span className="text-xs font-black text-[#17150f]">{initials}</span></div><div className="flex-1 min-w-0"><p className="text-xs font-bold text-[#17150f] truncate">{user?.name??"Utilizador"}</p><p className="text-[10px] font-semibold text-[#a39a86] truncate capitalize">{user?.perfilAcesso??"operador"}</p></div><button onClick={()=>logoutMutation.mutate()} className="text-[#b3aa95] hover:text-red-500" title="Sair" disabled={logoutMutation.isPending}><LogOut size={15}/></button></div>):(<button onClick={()=>logoutMutation.mutate()} className="w-9 h-9 rounded-full bg-gradient-to-br from-[#f6bd5c] to-[#dd7f1d] text-xs font-black text-[#17150f]" title="Sair">{initials}</button>)}</div>
 </aside>
 <div className="flex-1 flex flex-col overflow-hidden">
 <header className="flex items-center justify-between px-5 sm:px-6 py-4 bg-white/85 backdrop-blur-xl shadow-[0_2px_16px_rgba(23,21,15,0.06)] border-b border-[#e9e2cf] shrink-0 relative z-10"><div className="flex items-center gap-4 min-w-0"><button onClick={()=>setMobileOpen(!mobileOpen)} className="lg:hidden p-2 rounded-xl hover:bg-[#faf3e0] text-[#6b6552]"><Menu size={20}/></button><div className="min-w-0">{title&&<h1 className="text-lg font-black tracking-tight text-[#17150f] truncate">{title}</h1>}{subtitle&&<p className="text-xs font-medium text-[#a39a86] truncate">{subtitle}</p>}</div></div><div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 text-xs font-bold text-emerald-700"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"/>Loja aberta · {relogio}</div></header>
 <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main><SmithFloating/>
 </div></div>);
}
