"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import {
  Plus,
  ClipboardList,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  Boxes,
  FileSpreadsheet,
  Layers,
  Sparkles,
} from "lucide-react";
import { formatDateShort } from "@/lib/utils";

interface InventoryItem {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  status: string;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  creator: { name: string; username: string } | null;
  _count: { records: number };
}

export default function DashboardPage() {
  const [inventarios, setInventarios] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchInventarios = async () => {
    try {
      const res = await fetch("/api/inventarios");
      const data = await res.json();
      if (data.inventarios) {
        setInventarios(data.inventarios);
      }
    } catch (err) {
      console.error("Erro ao buscar inventários:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventarios();
  }, []);

  const totalBensGeral = inventarios.reduce((acc, cur) => acc + cur._count.records, 0);
  const emAndamentoCount = inventarios.filter((i) => i.status === "EM_ANDAMENTO").length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="flex-1 p-4 max-w-4xl mx-auto w-full space-y-6">
        {/* Banner de Ação Rápida */}
        <div className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white rounded-3xl p-5 shadow-lg shadow-blue-500/15 space-y-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" />
              Painel Geral de Inventários
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Levantamento Patrimonial
            </h2>
            <p className="text-xs sm:text-sm text-blue-100">
              Escaneie tombamentos diretamente pelo celular com identificação instantânea.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/15">
              <span className="text-xs text-blue-200 block font-medium">Bens Registrados</span>
              <span className="text-2xl font-extrabold">{totalBensGeral}</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/15">
              <span className="text-xs text-blue-200 block font-medium">Em Andamento</span>
              <span className="text-2xl font-extrabold">{emAndamentoCount}</span>
            </div>
          </div>

          <Link
            href="/inventarios/novo"
            className="w-full py-3.5 px-4 bg-white text-blue-700 hover:bg-blue-50 active:scale-[0.98] rounded-2xl font-bold flex items-center justify-center gap-2 shadow-md transition-all text-sm sm:text-base"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>Criar Novo Inventário</span>
          </Link>
        </div>

        {/* Atalhos Rápidos */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/bens"
            className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 transition-all flex items-center gap-3 shadow-sm"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Catálogo Base</h3>
              <p className="text-xs text-slate-500">Bens conhecidos</p>
            </div>
          </Link>

          <Link
            href="/importar"
            className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 transition-all flex items-center gap-3 shadow-sm"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">Importar</h3>
              <p className="text-xs text-slate-500">Planilhas antigas</p>
            </div>
          </Link>
        </div>

        {/* Lista de Inventários */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-blue-600" />
              Inventários Criados
            </h3>
            <span className="text-xs font-semibold text-slate-500 bg-slate-200/70 px-2.5 py-0.5 rounded-full">
              {inventarios.length}
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-slate-400 space-y-2">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-medium">Carregando inventários...</p>
            </div>
          ) : inventarios.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
                <Layers className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-800">Nenhum inventário criado ainda</h4>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Inicie um novo inventário para começar a escanear e conferir os bens patrimoniais.
              </p>
              <Link
                href="/inventarios/novo"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold shadow-sm hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                Criar primeiro inventário
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {inventarios.map((inv) => {
                const isFinalizado = inv.status === "FINALIZADO";
                return (
                  <Link
                    key={inv.id}
                    href={`/inventarios/${inv.id}`}
                    className="block bg-white p-4 rounded-2xl border border-slate-200/90 hover:border-blue-400 hover:shadow-md transition-all active:scale-[0.99] group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              isFinalizado
                                ? "bg-slate-100 text-slate-600"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {isFinalizado ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-slate-500" />
                                Finalizado
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-emerald-600" />
                                Em Andamento
                              </>
                            )}
                          </span>
                          {inv.location && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-medium">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {inv.location}
                            </span>
                          )}
                        </div>

                        <h4 className="font-bold text-slate-900 group-hover:text-blue-600 text-base leading-snug">
                          {inv.name}
                        </h4>

                        {inv.description && (
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {inv.description}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-black text-blue-600">
                          {inv._count.records}
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                          Bens
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 font-medium">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        Início: {formatDateShort(inv.startedAt)}
                      </span>
                      <span className="flex items-center gap-1 text-blue-600 font-bold group-hover:translate-x-0.5 transition-transform">
                        Abrir
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
