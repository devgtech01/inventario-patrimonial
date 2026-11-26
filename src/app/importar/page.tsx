"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import {
  FileSpreadsheet,
  Upload,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Layers,
  FileCheck,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

interface ImportPreview {
  filename: string;
  sheets: string[];
  activeSheet: string;
  totalRows: number;
  columns: string[];
  suggestedMapping: Record<string, string>;
  previewRows: Record<string, unknown>[];
}

export default function ImportarPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [conflictPolicy, setConflictPolicy] = useState("UPDATE"); // UPDATE, KEEP

  // Mapeamento selecionado pelo usuário
  const [mapping, setMapping] = useState({
    assetNumber: "",
    description: "",
    brand: "",
    model: "",
    serialNumber: "",
    category: "",
    location: "",
  });

  const [importResult, setImportResult] = useState<{
    insertedRows: number;
    updatedRows: number;
    skippedRows: number;
    totalRows: number;
  } | null>(null);

  // Analisar arquivo enviado
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFile(selected);
    setPreview(null);
    setImportResult(null);
    analyzeFile(selected);
  };

  const analyzeFile = async (targetFile: File, sheetName?: string) => {
    setAnalyzing(true);
    const formData = new FormData();
    formData.append("file", targetFile);
    if (sheetName) formData.append("sheet", sheetName);

    try {
      const res = await fetch("/api/importar", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao analisar arquivo.");
        setAnalyzing(false);
        return;
      }

      setPreview(data);
      setSelectedSheet(data.activeSheet);
      setMapping({
        assetNumber: data.suggestedMapping.assetNumber || "",
        description: data.suggestedMapping.description || "",
        brand: data.suggestedMapping.brand || "",
        model: data.suggestedMapping.model || "",
        serialNumber: data.suggestedMapping.serialNumber || "",
        category: data.suggestedMapping.category || "",
        location: data.suggestedMapping.location || "",
      });

      toast.success(`Planilha analisada: ${data.totalRows} linhas encontradas.`);
    } catch {
      toast.error("Erro ao enviar arquivo para análise.");
    } finally {
      setAnalyzing(false);
    }
  };

  // Executar a importação
  const handleConfirmImport = async () => {
    if (!file || !preview) return;
    if (!mapping.assetNumber) {
      toast.warning("Selecione qual coluna corresponde ao Número de Tombamento.");
      return;
    }

    setImporting(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("sheet", selectedSheet);
    formData.append("mapping", JSON.stringify(mapping));
    formData.append("conflictPolicy", conflictPolicy);

    try {
      const res = await fetch("/api/importar/confirm", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Erro ao processar importação.");
        setImporting(false);
        return;
      }

      setImportResult(data);
      toast.success("Importação concluída com sucesso!");
    } catch {
      toast.error("Falha durante o processamento da importação.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-16">
      <Navbar />

      <main className="flex-1 p-4 max-w-4xl mx-auto w-full space-y-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            Importar Inventários Anteriores
          </h2>
          <p className="text-xs text-slate-500">
            Envie planilhas Excel (.xlsx, .xls) ou arquivos .csv para alimentar a base histórica de bens.
          </p>
        </div>

        {/* 1. Área de Upload de Arquivo */}
        {!importResult && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <label className="block border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 hover:bg-emerald-50/30">
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <span className="block text-sm font-bold text-slate-800">
                {file ? file.name : "Clique para selecionar a planilha (.xlsx ou .csv)"}
              </span>
              <span className="block text-xs text-slate-400 mt-1">
                Tamanho máximo permitido: 15MB
              </span>
            </label>

            {analyzing && (
              <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                <span>Analisando estrutura do arquivo e cabeçalhos...</span>
              </div>
            )}
          </div>
        )}

        {/* 2. Configurações de Mapeamento e Pré-Visualização */}
        {preview && !importResult && (
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            {/* Seleção de Aba se houver múltiplas */}
            {preview.sheets.length > 1 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Selecione a Aba da Planilha
                </label>
                <select
                  value={selectedSheet}
                  onChange={(e) => {
                    setSelectedSheet(e.target.value);
                    if (file) analyzeFile(file, e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl font-medium"
                >
                  {preview.sheets.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Mapeamento de Colunas */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                Mapeamento de Colunas
              </h3>
              <p className="text-xs text-slate-500">
                Identificamos automaticamente as colunas mais prováveis. Ajuste se necessário:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Coluna Tombamento */}
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-blue-900 uppercase">
                    Número do Tombamento * (Obrigatório)
                  </label>
                  <select
                    value={mapping.assetNumber}
                    onChange={(e) => setMapping({ ...mapping, assetNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-blue-300 rounded-lg font-bold text-blue-900"
                  >
                    <option value="">-- Selecione a coluna --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Coluna Descrição */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Descrição do Bem
                  </label>
                  <select
                    value={mapping.description}
                    onChange={(e) => setMapping({ ...mapping, description: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="">-- Opcional / Sem coluna --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Coluna Marca */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Marca
                  </label>
                  <select
                    value={mapping.brand}
                    onChange={(e) => setMapping({ ...mapping, brand: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="">-- Opcional --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Coluna Modelo */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Modelo
                  </label>
                  <select
                    value={mapping.model}
                    onChange={(e) => setMapping({ ...mapping, model: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="">-- Opcional --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Coluna Nº de Série */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Nº de Série
                  </label>
                  <select
                    value={mapping.serialNumber}
                    onChange={(e) => setMapping({ ...mapping, serialNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="">-- Opcional --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Coluna Localização */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Localização / Setor
                  </label>
                  <select
                    value={mapping.location}
                    onChange={(e) => setMapping({ ...mapping, location: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="">-- Opcional --</option>
                    {preview.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Política de Resolução de Conflitos */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase">
                Quando o mesmo tombamento já existir no catálogo:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="policy"
                    value="UPDATE"
                    checked={conflictPolicy === "UPDATE"}
                    onChange={(e) => setConflictPolicy(e.target.value)}
                  />
                  <span>Atualizar com os dados do arquivo</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="policy"
                    value="KEEP"
                    checked={conflictPolicy === "KEEP"}
                    onChange={(e) => setConflictPolicy(e.target.value)}
                  />
                  <span>Manter a descrição atual do catálogo (ignorar conflitos)</span>
                </label>
              </div>
            </div>

            {/* Prévia das primeiras 5 linhas */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 uppercase block">
                Amostra dos Dados Encontrados (Primeiras 5 linhas)
              </span>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full text-[11px] text-left">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      {preview.columns.map((col) => (
                        <th key={col} className="px-3 py-2 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.previewRows.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {preview.columns.map((col) => (
                          <td key={col} className="px-3 py-1.5 whitespace-nowrap text-slate-600">
                            {String(row[col] || "-")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Botão de Confirmação */}
            <button
              onClick={handleConfirmImport}
              disabled={importing || !mapping.assetNumber}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black rounded-xl text-sm shadow-md shadow-emerald-600/25 flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
            >
              {importing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Processando {preview.totalRows} registros...</span>
                </>
              ) : (
                <>
                  <FileCheck className="w-5 h-5" />
                  <span>Confirmar e Importar {preview.totalRows} Bens</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* 3. Relatório de Sucesso da Importação */}
        {importResult && (
          <div className="bg-white p-6 rounded-2xl border border-emerald-200 shadow-sm space-y-4 text-center">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-slate-900">
              Importação Concluída com Sucesso!
            </h3>

            <div className="grid grid-cols-3 gap-2 max-w-sm mx-auto">
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">Inseridos</span>
                <span className="text-xl font-black text-emerald-700">{importResult.insertedRows}</span>
              </div>
              <div className="bg-blue-50 p-3 rounded-xl border border-blue-200">
                <span className="text-[10px] font-bold text-blue-800 uppercase block">Atualizados</span>
                <span className="text-xl font-black text-blue-700">{importResult.updatedRows}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-600 uppercase block">Ignorados</span>
                <span className="text-xl font-black text-slate-700">{importResult.skippedRows}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => {
                  setFile(null);
                  setPreview(null);
                  setImportResult(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Importar Outro Arquivo
              </button>
              <a
                href="/bens"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm"
              >
                Ver Catálogo de Bens
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
