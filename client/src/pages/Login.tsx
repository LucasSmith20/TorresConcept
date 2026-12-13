import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function Login() {
  const [, navigate] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: () => {
      toast.success("Bora, bem-vindo ao Torres Concept!");
      navigate("/dashboard");
    },
    onError: (err) => {
      toast.error(err.message || "Usuário ou senha inválidos");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error("Preenche usuário e senha aí");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  const hora = new Date().getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";

  return (
    <div className="fixed inset-0 flex bg-[#f7f5f0] text-[#17150f] overflow-hidden">
      <aside className="hidden lg:flex w-[52%] relative overflow-hidden flex-col justify-between p-12 bg-gradient-to-br from-[#17150f] via-[#221d12] to-[#3a2c10] text-white">
        <div className="absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full opacity-25 blur-3xl bg-[#e8a33d]" />
        <div className="absolute -bottom-40 -left-24 w-[420px] h-[420px] rounded-full opacity-15 blur-3xl bg-[#ff7a1a]" />
        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#f2b04a] to-[#d97c1e] flex items-center justify-center font-black text-[#17150f] text-lg shadow-lg shadow-black/30">TC</div>
          <div>
            <p className="font-bold leading-none text-lg">Torres Concept</p>
            <p className="text-xs text-white/60 mt-1">Operação · Shopee · Mercado Livre · TikTok</p>
          </div>
        </div>
        <div className="relative">
          <p className="text-[#f2b04a] font-semibold tracking-wide text-sm uppercase">1 ano · 1 milhão</p>
          <h1 className="mt-3 text-5xl font-black leading-[1.05]">A loja inteira<br />num lugar só.</h1>
          <p className="mt-4 text-white/70 max-w-md text-base leading-relaxed">Pedidos, etiquetas, estoque, recompra, atendimento e caixa — com o Smith de olho em tudo, pra você só vender.</p>
          <div className="mt-8 grid grid-cols-3 gap-3 max-w-md">
            {[["24,7 mil", "avaliações"], ["4,8 ★", "na Shopee"], ["3 canais", "num painel"]].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur px-4 py-3">
                <p className="font-extrabold text-lg leading-none">{v}</p>
                <p className="text-[11px] text-white/55 mt-1">{l}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/40">Feito pela equipe Torres Concept · Osasco/SP</p>
      </aside>
      <main className="flex-1 flex items-center justify-center p-6 relative">
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full opacity-30 blur-3xl bg-[#f6d9a8] pointer-events-none" />
        <div className="relative w-full max-w-[400px]" style={{ animation: "fadeInUp .5s cubic-bezier(.23,1,.32,1) both" }}>
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#f2b04a] to-[#d97c1e] flex items-center justify-center font-black text-[#17150f]">TC</div>
            <p className="font-bold text-lg">Torres Concept</p>
          </div>
          <h2 className="text-3xl font-black tracking-tight">{saudacao}, equipe 👋</h2>
          <p className="text-sm text-[#6b6557] mt-2">Entra aí pra ver como a loja tá hoje.</p>
          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs font-bold uppercase tracking-wider text-[#6b6557]">Usuário</Label>
              <Input id="username" type="text" autoComplete="username" placeholder="seu.usuario" value={username} onChange={(e) => setUsername(e.target.value)} disabled={loginMutation.isPending} className="h-12 rounded-xl bg-white border-[#e5dfd2] text-[15px] shadow-sm focus-visible:ring-[#e8a33d]/40 focus-visible:border-[#e8a33d]" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-bold uppercase tracking-wider text-[#6b6557]">Senha</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loginMutation.isPending} className="h-12 rounded-xl bg-white border-[#e5dfd2] text-[15px] shadow-sm pr-16 focus-visible:ring-[#e8a33d]/40 focus-visible:border-[#e8a33d]" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#a39a86] hover:text-[#d97c1e] transition-colors">{showPassword ? "Ocultar" : "Mostrar"}</button>
              </div>
            </div>
            <Button type="submit" disabled={loginMutation.isPending} className="w-full h-12 rounded-xl font-extrabold text-[15px] bg-gradient-to-r from-[#f2b04a] to-[#e07b1f] text-[#17150f] shadow-lg shadow-[#e8a33d]/30 hover:brightness-105 active:scale-[.98] transition-all border-none">
              {loginMutation.isPending ? "Entrando..." : "Entrar e vender →"}
            </Button>
          </form>
          <div className="mt-8 flex items-center gap-2 text-xs text-[#a39a86]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Sistema online · acesso só da equipe
          </div>
        </div>
      </main>
      <style>{`@keyframes fadeInUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );
}
