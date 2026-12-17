import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Dashboard from "./pages/Dashboard";
import Etiquetas from "./pages/Etiquetas";
import Expedicao from "./pages/Expedicao";
import Estoque from "./pages/Estoque";
import Produtos from "./pages/Produtos";
import Recompras from "./pages/Recompras";
import Ponto from "./pages/Ponto";
import PontoAdmin from "./pages/PontoAdmin";
import Fornecedores from "./pages/Fornecedores";
import Recibos from "./pages/Recibos";
import Usuarios from "./pages/Usuarios";
import Pagamentos from "./pages/Pagamentos";
import Integracoes from "./pages/Integracoes"; import SimulacaoWriteback from "./pages/SimulacaoWriteback";
import NotasFiscais from "./pages/NotasFiscais";
import Reputacao from "./pages/Reputacao";
import Chat from "./pages/Chat";
import Atendimento from "./pages/Atendimento";
import Analise from "./pages/Analise";
import Financeiro from "./pages/Financeiro"; import FinanceiroShopee from "./pages/FinanceiroShopee";
import Api from "./pages/Api";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Home from "./pages/Home";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/login" component={Login} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/etiquetas" component={Etiquetas} />
      <Route path="/expedicao" component={Expedicao} />
      <Route path="/produtos" component={Produtos} />
      <Route path="/estoque" component={Estoque} />
      <Route path="/recompras" component={Recompras} />
      <Route path="/ponto" component={Ponto} />
      <Route path="/ponto-admin" component={PontoAdmin} />
      <Route path="/fornecedores" component={Fornecedores} />
      <Route path="/recibos" component={Recibos} />
      <Route path="/usuarios" component={Usuarios} />
      <Route path="/pagamentos" component={Pagamentos} />
      <Route path="/integracoes" component={Integracoes} /> <Route path="/simulacao-writeback" component={SimulacaoWriteback} />
      <Route path="/notas-fiscais" component={NotasFiscais} />
      <Route path="/reputacao" component={Reputacao} />
      <Route path="/chat" component={Chat} />
      <Route path="/atendimento" component={Atendimento} />
      <Route path="/analise" component={Analise} />
      <Route path="/financeiro" component={Financeiro} /> <Route path="/financeiro-shopee" component={FinanceiroShopee} />
      <Route path="/api" component={Api} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
