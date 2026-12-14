import { useState } from "react";
import { Link } from "wouter";
import { MessageCircle, X } from "lucide-react";

export default function SmithFloating() {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {aberto && (
        <div className="w-64 rounded-3xl bg-white border border-[#e9e2cf] shadow-[0_18px_40px_rgba(23,21,15,.25)] p-4" style={{ animation: "fadeInUp .3s cubic-bezier(.23,1,.32,1) both" }}>
          <div className="flex items-center justify-between">
            <p className="font-black tracking-tight text-[#17150f]">Smith de plantão</p>
            <button type="button" onClick={() => setAberto(false)} className="text-[#b3aa95] hover:text-[#17150f]" aria-label="Fechar"><X size={16} /></button>
          </div>
          <p className="text-xs text-[#6b6557] mt-1 leading-relaxed">Fala comigo aqui — áudio, texto ou comando, eu repasso pra equipa na hora.</p>
          <Link href="/chat" onClick={() => setAberto(false)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f6bd5c] to-[#e8a33d] text-[#17150f] text-xs font-extrabold px-3.5 py-2 shadow-[0_8px_18px_rgba(232,163,61,.35)]">
            <MessageCircle size={13} /> Abrir o chat
          </Link>
        </div>
      )}
      <button type="button" onClick={() => setAberto(!aberto)} aria-label={aberto ? "Fechar Smith" : "Abrir Smith"} className="h-14 w-14 rounded-full shadow-xl shadow-[#e8a93d]/40 ring-2 ring-white/70 hover:scale-105 active:scale-95 transition-transform bg-gradient-to-br from-[#f6bd5c] to-[#dd7f1d] text-[#17150f] font-black text-xl shadow-[0_12px_28px_rgba(232,163,61,.45)] ring-1 ring-white/40 hover:scale-105 active:scale-95 transition-all flex items-center justify-center">
        {aberto ? <X size={20} /> : "S"}
      </button>
      <style>{`@keyframes fadeInUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );
}
