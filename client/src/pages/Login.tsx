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
      toast.success("Bem-vindo ao Torres Concept!");
      navigate("/dashboard");
    },
    onError: (err) => {
      toast.error(err.message || "Usuário ou senha inválidos");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error("Preencha todos os campos");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-[oklch(0.10_0.005_260)]">
      {/* Animated background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full opacity-10"
          style={{
            background: "radial-gradient(circle, oklch(0.72 0.12 55), transparent 70%)",
            animation: "pulse 8s ease-in-out infinite",
          }}
        />
        <div
          className="absolute -bottom-40 -left-40 w-[500px] h-[500px] rounded-full opacity-8"
          style={{
            background: "radial-gradient(circle, oklch(0.65 0.14 42), transparent 70%)",
            animation: "pulse 10s ease-in-out infinite reverse",
          }}
        />
        {/* Grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(oklch(0.72 0.12 55) 1px, transparent 1px), linear-gradient(90deg, oklch(0.72 0.12 55) 1px, transparent 1px)`,
            backgroundSize: "60px 60px",
          }}
        />
      </div>

      {/* Login card */}
      <div
        className="relative w-full max-w-md mx-4"
        style={{
          animation: "fadeInUp 0.5s cubic-bezier(0.23, 1, 0.32, 1) both",
        }}
      >
        {/* Glass card */}
        <div
          className="rounded-2xl p-8 border"
          style={{
            background: "oklch(0.14 0.006 260 / 0.85)",
            backdropFilter: "blur(24px)",
            borderColor: "oklch(0.72 0.12 55 / 0.2)",
            boxShadow: "0 32px 64px oklch(0 0 0 / 0.5), 0 0 0 1px oklch(0.72 0.12 55 / 0.1) inset",
          }}
        >
          {/* Logo section */}
          <div className="text-center mb-8">
            {/* TC Monogram */}
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 relative"
              style={{
                background: "linear-gradient(135deg, oklch(0.72 0.12 55), oklch(0.55 0.10 50))",
                boxShadow: "0 8px 32px oklch(0.72 0.12 55 / 0.4)",
              }}
            >
              <span className="text-2xl font-bold text-black font-['Playfair_Display']">TC</span>
            </div>
            <h1
              className="text-2xl font-bold tracking-wide"
              style={{
                color: "oklch(0.95 0.002 260)",
                fontFamily: "'Playfair Display', serif",
              }}
            >
              Torres Concept
            </h1>
            <p className="text-sm mt-1" style={{ color: "oklch(0.55 0.008 260)" }}>
              Sistema de Gestão Operacional
            </p>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 mb-6">
            <div className="flex-1 h-px" style={{ background: "oklch(0.72 0.12 55 / 0.2)" }} />
            <span className="text-xs uppercase tracking-widest" style={{ color: "oklch(0.72 0.12 55)" }}>
              Acesso
            </span>
            <div className="flex-1 h-px" style={{ background: "oklch(0.72 0.12 55 / 0.2)" }} />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="username"
                className="text-xs uppercase tracking-wider font-medium"
                style={{ color: "oklch(0.65 0.008 260)" }}
              >
                Usuário
              </Label>
              <div className="relative">
                <Input
                  id="username"
                  type="text"
                  autoComplete="username"
                  placeholder="seu.usuario"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loginMutation.isPending}
                  className="h-11 pl-4 pr-4 text-sm transition-all duration-200"
                  style={{
                    background: "oklch(0.18 0.006 260 / 0.8)",
                    border: "1px solid oklch(0.30 0.008 260)",
                    color: "oklch(0.95 0.002 260)",
                    outline: "none",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "oklch(0.72 0.12 55)";
                    e.target.style.boxShadow = "0 0 0 3px oklch(0.72 0.12 55 / 0.15)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "oklch(0.30 0.008 260)";
                    e.target.style.boxShadow = "none";
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="password"
                className="text-xs uppercase tracking-wider font-medium"
                style={{ color: "oklch(0.65 0.008 260)" }}
              >
                Senha
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loginMutation.isPending}
                  className="h-11 pl-4 pr-12 text-sm transition-all duration-200"
                  style={{
                    background: "oklch(0.18 0.006 260 / 0.8)",
                    border: "1px solid oklch(0.30 0.008 260)",
                    color: "oklch(0.95 0.002 260)",
                    outline: "none",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "oklch(0.72 0.12 55)";
                    e.target.style.boxShadow = "0 0 0 3px oklch(0.72 0.12 55 / 0.15)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "oklch(0.30 0.008 260)";
                    e.target.style.boxShadow = "none";
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs transition-colors duration-150"
                  style={{ color: "oklch(0.50 0.008 260)" }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = "oklch(0.72 0.12 55)")}
                  onMouseLeave={(e) => (e.currentTarget.style.color = "oklch(0.50 0.008 260)")}
                >
                  {showPassword ? "Ocultar" : "Ver"}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                disabled={loginMutation.isPending}
                className="w-full h-11 font-semibold text-sm tracking-wide transition-all duration-160"
                style={{
                  background: loginMutation.isPending
                    ? "oklch(0.55 0.10 50)"
                    : "linear-gradient(135deg, oklch(0.72 0.12 55), oklch(0.65 0.14 42))",
                  color: "oklch(0.10 0.005 260)",
                  border: "none",
                  boxShadow: loginMutation.isPending ? "none" : "0 4px 16px oklch(0.72 0.12 55 / 0.35)",
                  transform: "scale(1)",
                }}
                onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.97)")}
                onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
                onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
              >
                {loginMutation.isPending ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Entrando...
                  </span>
                ) : (
                  "Entrar"
                )}
              </Button>
            </div>
          </form>

          {/* Footer */}
          <div className="mt-6 text-center">
            <p className="text-xs" style={{ color: "oklch(0.40 0.006 260)" }}>
              © 2025 Torres Concept · Todos os direitos reservados
            </p>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 0.10; }
          50% { transform: scale(1.05); opacity: 0.15; }
        }
      `}</style>
    </div>
  );
}
