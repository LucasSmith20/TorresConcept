import { useEffect, useState } from "react";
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
  const [agora, setAgora] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: () => {
      toast.success("Bora, bem-vindo ao Torres Concept!");
      navigate("/dashboard");
    },
    onError: (err) => toast.error(err.message || "Usuário ou senha inválidos"),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error("Preenche usuário e senha aí");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  const hora = agora.getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const relogio = agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="fixed inset-0 flex bg-[#f6f3ec] text-[#17150f] overflow-hidden">
      <aside className="hidden lg:flex w-[54%] relative overflow-hidden flex-col justify-between p-12 text-white bg-[#14110b]">
        <div className="absolute inset-0 opacity-90" style={{ background: "radial-gradient(900px 600px at 85% -10%, rgba(232,163,61,.38), transparent 60%), radial-gradient(700px 500px at -10% 110%, rgba(255,122,26,.26), transparent 60%), linear-gradient(150deg,#191510 0%,#241b0e 55%,#3a2a10 100%)" }} />
        <div className="absolute inset-0 opacity-[.05]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)", backgroundSize: "56px 56px", maskImage: "radial-gradient(70% 70% at 50% 40%, black, transparent)" }} />
        <header className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#f6bd5c] to-[#dd7f1d] flex items-center justify-center font-black text-[#17150f] shadow-lg shadow-black/40 ring-1 ring-white/20">TC</div>
            <div>
              <p className="font-extrabold leading-none text-[17px] tracking-tight">Torres Concept</p>
              <p className="text-[11px] text-white/55 mt-1 tracking-wide">SHOPEE · MERCADO LIVRE · TIKTOK SHOP</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-white/5 border border-white/10 backdrop-blur px-3 py-1.5 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Loja aberta · {relogio}
          </div>
        </header>
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#f2b04a]/40 bg-[#f2b04a]/10 px-3 py-1 text-[11px] font-extrabold tracking-[.18em] text-[#f6bd5c]">1 ANO · 1 MILHÃO</p>
          <h1 className="mt-5 text-[64px] font-black leading-[.98] tracking-tight">
            A loja inteira<br />
            <span className="bg-gradient-to-r from-[#f6bd5c] via-[#f09a2e] to-[#ff7a1a] bg-clip-text text-transparent">num lugar só.</span>
          </h1>
          <p className="mt-5 text-white/65 max-w-[440px] text-[15px] leading-relaxed">Pedidos, etiquetas, estoque, recompra, atendimento e caixa — com o Smith de olho em tudo, pra você só vender.</p>
          <div className="mt-9 grid grid-cols-3 gap-3 max-w-[520px]">
            {[["24,7 mil", "avaliações na Shopee", "+46 respondidas ontem"], ["4,8 ★", "nota da loja", "Vendedor Indicado"], ["R$ 206 mil", "vendas em 30 dias", "8.080 pedidos"]].map(([v, l, s], i) => (
              <div key={l} className="rounded-2xl bg-white/[.06] border border-white/10 backdrop-blur-md px-4 py-4 shadow-xl shadow-black/20" style={{ animation: `floaty 6s ease-in-out ${i * 0.7}s infinite` }}>
                <p className="font-black text-[22px] leading-none tracking-tight">{v}</p>
                <p className="text-[11px] text-white/55 mt-1.5">{l}</p>
                <p className="text-[11px] font-semibold text-[#f6bd5c] mt-2">{s}</p>
              </div>
            ))}
          </div>
        </div>
        <footer className="relative flex items-center justify-between text-[11px] text-white/40">
          <span>Feito pela equipe Torres Concept · Osasco/SP</span>
          <span className="font-semibold text-white/55">Smith de plantão 🤖</span>
        </footer>
      </aside>
      <main className="flex-1 flex items-center justify-center p-6 relative">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-40 blur-3xl bg-[#f6d9a8] pointer-events-none" />
        <div className="absolute -bottom-32 -left-24 w-80 h-80 rounded-full opacity-30 blur-3xl bg-[#ffd9c2] pointer-events-none" />
        <div className="relative w-full max-w-[410px]" style={{ animation: "fadeInUp .55s cubic-bezier(.23,1,.32,1) both" }}>
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#f6bd5c] to-[#dd7f1d] flex items-center justify-center font-black text-[#17150f]">TC</div>
            <div>
              <p className="font-extrabold leading-none">Torres Concept</p>
              <p className="text-[11px] text-[#a39a86] mt-1">1 ANO · 1 MILHÃO</p>
            </div>
          </div>
          <h2 className="text-[34px] font-black tracking-tight leading-none">{saudacao}, equipe 👋</h2>
          <p className="text-sm text-[#6b6557] mt-2.5">Entra aí pra ver como a loja tá hoje.</p>
          <form onSubmit={handleSubmit} className="mt-9 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#8a8271]">Usuário</Label>
              <Input id="username" type="text" autoComplete="username" placeholder="seu.usuario" value={username} onChange={(e) => setUsername(e.target.value)} disabled={loginMutation.isPending} className="h-[52px] rounded-2xl bg-white border-[#e7e0cf] text-[15px] px-4 shadow-[0_2px_10px_rgba(23,21,15,.05)] focus-visible:ring-[#e8a33d]/35 focus-visible:border-[#e8a33d] transition-all" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#8a8271]">Senha</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loginMutation.isPending} className="h-[52px] rounded-2xl bg-white border-[#e7e0cf] text-[15px] px-4 pr-20 shadow-[0_2px_10px_rgba(23,21,15,.05)] focus-visible:ring-[#e8a33d]/35 focus-visible:border-[#e8a33d] transition-all" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#b3aa95] hover:text-[#dd7f1d] transition-colors">{showPassword ? "Ocultar" : "Mostrar"}</button>
              </div>
            </div>
            <Button type="submit" disabled={loginMutation.isPending} className="w-full h-[52px] rounded-2xl font-black text-[15px] tracking-tight bg-gradient-to-r from-[#f6bd5c] via-[#f09a2e] to-[#e07b1f] text-[#17150f] shadow-[0_12px_28px_rgba(232,163,61,.35)] hover:shadow-[0_16px_34px_rgba(232,163,61,.45)] hover:-translate-y-px active:translate-y-0 active:scale-[.985] transition-all border-none">
              {loginMutation.isPending ? "Entrando..." : "Entrar e vender →"}
            </Button>
          </form>
          <div className="mt-9 flex items-center justify-between text-xs text-[#a39a86]">
            <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Sistema online</span>
            <span>Acesso só da equipe</span>
          </div>
        </div>
      </main>
      <style>{`
        @keyframes fadeInUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
        @keyframes floaty{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
      `}</style>
    </div>
  );
}
