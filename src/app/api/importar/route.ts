import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import * as XLSX from "xlsx";

// POST /api/importar - Analisa arquivo XLSX ou CSV, extrai abas, colunas e prévia
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const selectedSheet = formData.get("sheet") as string | null;

    if (!file) {
      return NextResponse.json({ error: "Nenhum arquivo enviado." }, { status: 400 });
    }

    const filename = file.name;
    const isXlsx = filename.endsWith(".xlsx") || filename.endsWith(".xls");
    const isCsv = filename.endsWith(".csv");

    if (!isXlsx && !isCsv) {
      return NextResponse.json(
        { error: "Formato de arquivo inválido. Envie arquivos .xlsx, .xls ou .csv." },
        { status: 400 }
      );
    }

    // Limite de 15MB
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "O arquivo excede o limite máximo permitido de 15MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const sheetNames = workbook.SheetNames;

    if (sheetNames.length === 0) {
      return NextResponse.json({ error: "A planilha não contém abas legíveis." }, { status: 400 });
    }

    const activeSheetName =
      selectedSheet && sheetNames.includes(selectedSheet)
        ? selectedSheet
        : sheetNames[0];

    const worksheet = workbook.Sheets[activeSheetName];
    // Converter para array de objetos (linhas)
    const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: "",
      raw: false,
    });

    if (rawData.length === 0) {
      return NextResponse.json(
        { error: "A aba selecionada não possui linhas ou está vazia." },
        { status: 400 }
      );
    }

    // Detectar colunas do cabeçalho
    const firstRow = rawData[0];
    const columns = Object.keys(firstRow).filter((col) => col && !col.startsWith("__EMPTY"));

    // Amostra de 5 linhas para prévia e mapeamento visual
    const previewRows = rawData.slice(0, 5);

    // Sugestão automática inteligente de mapeamento
    const suggestedMapping: Record<string, string> = {
      assetNumber: "",
      description: "",
      brand: "",
      model: "",
      serialNumber: "",
      category: "",
      location: "",
    };

    columns.forEach((col) => {
      const lower = col.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (
        !suggestedMapping.assetNumber &&
        (lower.includes("tombo") || lower.includes("patrimon") || lower.includes("codigo") || lower.includes("id"))
      ) {
        suggestedMapping.assetNumber = col;
      } else if (
        !suggestedMapping.description &&
        (lower.includes("descri") || lower.includes("especifica") || lower.includes("item") || lower.includes("bem"))
      ) {
        suggestedMapping.description = col;
      } else if (!suggestedMapping.brand && (lower.includes("marca") || lower.includes("fabricante"))) {
        suggestedMapping.brand = col;
      } else if (!suggestedMapping.model && lower.includes("modelo")) {
        suggestedMapping.model = col;
      } else if (!suggestedMapping.serialNumber && (lower.includes("serie") || lower.includes("serial"))) {
        suggestedMapping.serialNumber = col;
      } else if (!suggestedMapping.category && (lower.includes("categor") || lower.includes("tipo") || lower.includes("grupo"))) {
        suggestedMapping.category = col;
      } else if (!suggestedMapping.location && (lower.includes("local") || lower.includes("setor") || lower.includes("unidade") || lower.includes("comarca"))) {
        suggestedMapping.location = col;
      }
    });

    return NextResponse.json({
      success: true,
      filename,
      sheets: sheetNames,
      activeSheet: activeSheetName,
      totalRows: rawData.length,
      columns,
      suggestedMapping,
      previewRows,
    });
  } catch (error) {
    console.error("Erro ao analisar arquivo de importação:", error);
    return NextResponse.json(
      { error: "Falha ao processar o arquivo. Verifique se o arquivo não está corrompido." },
      { status: 500 }
    );
  }
}
