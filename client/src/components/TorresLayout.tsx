import { useAuth } from "@/_core/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  Box,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Home,
  LineChart,
  LogOut,
  Package,
  PackageCheck,
  Plug,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  Users,
  Menu,
  MessageCircle,
  MessageSquare,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { modulosVisiveisParaUsuario } from "@/lib/modulos";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  // Bloqueia o item a admins, independente de modulosAcesso (usado nas
  // áreas sensíveis: financeiro, integrações, usuários, etc.)
  adminOnly?: boolean;
  // Chave em MODULOS_CONFIGURAVEIS (client/src/lib/modulos.ts). Itens sem
  // `modulo` e sem `adminOnly` ficam sempre visíveis para qualquer logado.
  modulo?: string;
}

const navGroups: { section: string; items: NavItem[] }[] = [
  {
    section: "Operação",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: Home, modulo: "dashboard" },
      { href: "/etiquetas", label: "Etiquetas", icon: Tag, modulo: "etiquetas" },
      { href: "/expedicao", label: "Expedição", icon: Truck, modulo: "expedicao" },
      { href: "/atendimento", label: "Atendimento", icon: MessageSquare, modulo: "atendimento" },
      { href: "/produtos", label: "Produtos", icon: Box, modulo: "produtos" },
      { href: "/estoque", label: "Estoque", icon: PackageCheck, modulo: "estoque" },
      { href: "/recompras", label: "Recompras", icon: RefreshCw, modulo: "recompras" },
    ],
  },
  {
    section: "Financeiro",
    items: [
      { href: "/analise", label: "Análise & Insights", icon: LineChart, adminOnly: true },
      { href: "/financeiro", label: "Financeiro", icon: Wallet, adminOnly: true },
      { href: "/pagamentos", label: "Folha de Pagamento", icon: Package, adminOnly: true },
      { href: "/notas-fiscais", label: "Notas Fiscais", icon: Receipt, adminOnly: true },
    ],
  },
  {
    section: "Plataforma",
    items: [
      { href: "/integracoes", label: "Integrações", icon: Plug, adminOnly: true },
      { href: "/reputacao", label: "Reputação", icon: Star, adminOnly: true },
      { href: "/api", label: "API", icon: Code2, adminOnly: true },
    ],
  },
  {
    section: "Equipa",
    items: [
      { href: "/ponto", label: "Meu Ponto", icon: Clock, modulo: "ponto" },
      { href: "/chat", label: "Chat da Equipa", icon: MessageCircle, modulo: "chat" },
      { href: "/ponto-admin", label: "Ponto (Admin)", icon: BarChart3, adminOnly: true },
      { href: "/usuarios", label: "Usuários", icon: Users, adminOnly: true },
    ],
  },
  {
    section: "Cadastros",
    items: [
      { href: "/fornecedores", label: "Fornecedores", icon: ShoppingBag, modulo: "fornecedores" },
      { href: "/recibos", label: "Recibos", icon: FileText, modulo: "recibos" },
    ],
  },
];

interface TorresLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export default function TorresLayout({ children, title, subtitle }: TorresLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [location] = useLocation();
  const { user, isAuthenticated, loading } = useAuth();
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => { window.location.href = "/login"; },
  });

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-muted-foreground text-sm">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    window.location.href = "/login";
    return null;
  }

  const initials = user?.name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() ?? "TC";
  const modulosVisiveis = modulosVisiveisParaUsuario(user);

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:relative z-50 flex flex-col h-full bg-sidebar sidebar-elevated transition-all duration-300 ease-in-out",
          collapsed ? "w-[72px]" : "w-64",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Logo Area */}
        <div className={cn("flex items-center border-b border-sidebar-border px-4 py-5", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && (
            <div className="flex items-center gap-3">
              <img
                src="/logo-torres-concept.png"
                alt="Torres Concept"
                className="w-9 h-9 rounded-lg object-contain bg-white shadow-elevation-xs ring-1 ring-black/5 p-0.5"
              />
              <div>
                <p className="font-serif text-sm font-semibold text-sidebar-foreground leading-tight">Torres Concept</p>
                <p className="text-[10px] text-sidebar-foreground/50 uppercase tracking-widest">Beauty & Beyond</p>
              </div>
            </div>
          )}
          {collapsed && (
            <img
              src="/logo-torres-concept.png"
              alt="TC"
              className="w-8 h-8 rounded-lg object-contain bg-white shadow-elevation-xs ring-1 ring-black/5 p-0.5"
            />
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex items-center justify-center w-6 h-6 rounded-md text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-4">
          {navGroups.map((group) => {
            const items = group.items.filter((item) => {
              if (item.adminOnly) return user?.role === "admin";
              if (item.modulo) return modulosVisiveis.includes(item.modulo);
              return true;
            });
            if (items.length === 0) return null;
            return (
              <div key={group.section} className="space-y-1">
                {!collapsed && (
                  <p className="px-3 mb-1 text-[10px] font-semibold text-sidebar-foreground/40 uppercase tracking-widest">
                    {group.section}
                  </p>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = location === item.href || (item.href !== "/dashboard" && location.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                        active
                          ? "bg-primary text-primary-foreground nav-item-active"
                          : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                        collapsed && "justify-center px-2"
                      )}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={18} className="shrink-0" />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User Area */}
        <div className={cn("border-t border-sidebar-border p-3", collapsed && "flex justify-center")}>
          {!collapsed ? (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                <span className="text-xs font-semibold text-primary">{initials}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-sidebar-foreground truncate">{user?.name ?? "Utilizador"}</p>
                <p className="text-[10px] text-sidebar-foreground/50 truncate capitalize">{user?.perfilAcesso ?? "operador"}</p>
              </div>
              <button
                onClick={() => logoutMutation.mutate()}
                className="text-sidebar-foreground/40 hover:text-destructive transition-colors"
                title="Sair"
                disabled={logoutMutation.isPending}
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => logoutMutation.mutate()}
              className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary hover:bg-destructive/20 hover:text-destructive transition-colors"
              title="Sair"
            >
              <span className="text-xs font-semibold">{initials}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex items-center justify-between px-6 py-4 glass-panel shadow-elevation-xs shrink-0 relative z-10">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-accent transition-colors"
            >
              <Menu size={20} />
            </button>
            <div>
              {title && <h1 className="text-lg font-serif font-semibold text-foreground">{title}</h1>}
              {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted text-xs text-muted-foreground">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              Sistema online
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
