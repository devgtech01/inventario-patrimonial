import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAssetNumberVariants } from "@/lib/asset-utils";
import * as XLSX from "xlsx";

// POST /api/inventarios/[id]/importar - Carrega a relação de bens da unidade para conferência
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const inventory = await prisma.inventory.findUnique({
      where: { id: params.id },
    });

    if (!inventory) {
      return NextResponse.json({ error: "Inventário não encontrado." }, { status: 404 });
    }

    if (inventory.status === "FINALIZADO") {
      return NextResponse.json(
        { error: "Inventário finalizado. Não é possível alterar itens." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Selecione um arquivo de planilha." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: "",
      raw: false,
    });

    if (!rawData || rawData.length === 0) {
      return NextResponse.json(
        { error: "A planilha enviada está vazia." },
        { status: 400 }
      );
    }

    // Detectar colunas automaticamente
    const sampleRow = rawData[0];
    const keys = Object.keys(sampleRow);

    const findKey = (patterns: RegExp[]): string | undefined => {
      for (const pattern of patterns) {
        const found = keys.find((k) => pattern.test(k.toLowerCase().trim()));
        if (found) return found;
      }
      return undefined;
    };

    const tomboKey = findKey([
      /^tombo/i,
      /^tombamento/i,
      /^patrim[oó]nio/i,
      /^c[oó]digo/i,
      /^n[uú]mero/i,
      /^id/i,
      /^tag/i,
      /^registro/i,
    ]);

    const descKey = findKey([
      /^descri[cç][aã]o/i,
      /^bem/i,
      /^especifica[cç][aã]o/i,
      /^material/i,
      /^item/i,
      /^nome/i,
      /^objeto/i,
    ]);

    const localKey = findKey([
      /^local/i,
      /^localiza[cç][aã]o/i,
      /^setor/i,
      /^sala/i,
      /^unidade/i,
      /^lota[cç][aã]o/i,
    ]);

    const marcaKey = findKey([/^marca/i, /^fabricante/i]);
    const modeloKey = findKey([/^modelo/i]);
    const serieKey = findKey([/^s[eé]rie/i, /^serial/i, /^num.*s[eé]rie/i]);

    if (!tomboKey) {
      return NextResponse.json(
        {
          error:
            "Não foi encontrada uma coluna de Tombamento/Patrimônio na planilha. Verifique o cabeçalho.",
        },
        { status: 400 }
      );
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const seenInFile = new Set<string>();

    for (const row of rawData) {
      const rawVal = row[tomboKey];
      if (!rawVal) {
        skipped++;
        continue;
      }

      const assetNumber = String(rawVal).trim();
      if (!assetNumber || seenInFile.has(assetNumber)) {
        skipped++;
        continue;
      }
      seenInFile.add(assetNumber);

      const description = descKey && row[descKey]
        ? String(row[descKey]).trim()
        : "Item da Unidade";
      const location = localKey && row[localKey]
        ? String(row[localKey]).trim()
        : inventory.location || null;
      const brand = marcaKey && row[marcaKey] ? String(row[marcaKey]).trim() : null;
      const model = modeloKey && row[modeloKey] ? String(row[modeloKey]).trim() : null;
      const serialNumber = serieKey && row[serieKey] ? String(row[serieKey]).trim() : null;

      // Verificar se já existe no inventário (considerando variantes com/sem zeros)
      const variants = getAssetNumberVariants(assetNumber);
      const existingRecord = await prisma.inventoryRecord.findFirst({
        where: {
          inventoryId: params.id,
          assetNumber: { in: variants },
        },
      });

      if (existingRecord) {
        // Se ainda estiver PENDENTE, podemos atualizar a descrição/local caso tenha mudado
        if (existingRecord.status === "PENDENTE") {
          await prisma.inventoryRecord.update({
            where: { id: existingRecord.id },
            data: {
              description: description || existingRecord.description,
              location: location || existingRecord.location,
              brand: brand || existingRecord.brand,
              model: model || existingRecord.model,
              serialNumber: serialNumber || existingRecord.serialNumber,
            },
          });
        }
        updated++;
      } else {
        // Criar registro como PENDENTE (bem previsto na unidade)
        await prisma.inventoryRecord.create({
          data: {
            inventoryId: params.id,
            assetNumber,
            description,
            location,
            brand,
            model,
            serialNumber,
            status: "PENDENTE",
            recordedBy: session.userId,
          },
        });
        inserted++;
      }

      // Atualizar também na tabela de catálogo Asset para manter a base sincronizada
      const existingAsset = await prisma.asset.findUnique({
        where: { assetNumber },
      });

      if (!existingAsset) {
        await prisma.asset.create({
          data: {
            assetNumber,
            description,
            brand,
            model,
            serialNumber,
            defaultLocation: location,
            source: "IMPORTACAO_UNIDADE",
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      totalRows: rawData.length,
      inserted,
      updated,
      skipped,
      message: `${inserted} bens carregados para conferência desta unidade (${updated} já existiam).`,
    });
  } catch (error) {
    console.error("Erro ao importar planilha para o inventário:", error);
    return NextResponse.json(
      { error: "Erro ao processar a planilha. Verifique o formato do arquivo." },
      { status: 500 }
    );
  }
}
