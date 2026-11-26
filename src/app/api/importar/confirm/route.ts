import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import * as XLSX from "xlsx";

// POST /api/importar/confirm - Executa a importação validando dados e aplicando política de conflito
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const sheet = formData.get("sheet") as string | null;
    const mappingJson = formData.get("mapping") as string | null;
    const conflictPolicy = (formData.get("conflictPolicy") as string) || "UPDATE"; // UPDATE, KEEP, SKIP

    if (!file || !mappingJson) {
      return NextResponse.json(
        { error: "Arquivo ou mapeamento de colunas ausente." },
        { status: 400 }
      );
    }

    const mapping = JSON.parse(mappingJson) as {
      assetNumber: string;
      description: string;
      brand?: string;
      model?: string;
      serialNumber?: string;
      category?: string;
      location?: string;
    };

    if (!mapping.assetNumber) {
      return NextResponse.json(
        { error: "A coluna de Número de Tombamento deve ser selecionada." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });

    const activeSheetName =
      sheet && workbook.SheetNames.includes(sheet)
        ? sheet
        : workbook.SheetNames[0];

    const worksheet = workbook.Sheets[activeSheetName];
    const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: "",
      raw: false,
    });

    let insertedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const seenInFile = new Set<string>();

    for (const row of rawData) {
      const rawTombo = row[mapping.assetNumber];
      if (!rawTombo) {
        skippedCount++;
        continue;
      }

      // Trata tombamento como string, preservando caracteres e zeros à esquerda
      const assetNumber = String(rawTombo).trim();
      if (!assetNumber || seenInFile.has(assetNumber)) {
        skippedCount++;
        continue;
      }
      seenInFile.add(assetNumber);

      const description = mapping.description && row[mapping.description]
        ? String(row[mapping.description]).trim()
        : "Sem descrição";

      const brand = mapping.brand && row[mapping.brand] ? String(row[mapping.brand]).trim() : null;
      const model = mapping.model && row[mapping.model] ? String(row[mapping.model]).trim() : null;
      const serialNumber = mapping.serialNumber && row[mapping.serialNumber] ? String(row[mapping.serialNumber]).trim() : null;
      const category = mapping.category && row[mapping.category] ? String(row[mapping.category]).trim() : null;
      const defaultLocation = mapping.location && row[mapping.location] ? String(row[mapping.location]).trim() : null;

      // Verificar se já existe na base
      const existing = await prisma.asset.findUnique({
        where: { assetNumber },
      });

      if (!existing) {
        await prisma.asset.create({
          data: {
            assetNumber,
            description,
            brand,
            model,
            serialNumber,
            category,
            defaultLocation,
            source: `IMPORT:${file.name}`,
          },
        });
        insertedCount++;
      } else {
        if (conflictPolicy === "UPDATE") {
          await prisma.asset.update({
            where: { id: existing.id },
            data: {
              ...(description !== "Sem descrição" && { description }),
              ...(brand && { brand }),
              ...(model && { model }),
              ...(serialNumber && { serialNumber }),
              ...(category && { category }),
              ...(defaultLocation && { defaultLocation }),
              source: `IMPORT:${file.name}`,
            },
          });
          updatedCount++;
        } else {
          // KEEP ou SKIP: mantém existente
          skippedCount++;
        }
      }
    }

    // Registrar o lote de importação
    await prisma.importBatch.create({
      data: {
        filename: file.name,
        totalRows: rawData.length,
        insertedRows: insertedCount,
        updatedRows: updatedCount,
        skippedRows: skippedCount,
        status: "COMPLETED",
        importedBy: session.userId,
      },
    });

    return NextResponse.json({
      success: true,
      filename: file.name,
      totalRows: rawData.length,
      insertedRows: insertedCount,
      updatedRows: updatedCount,
      skippedRows: skippedCount,
    });
  } catch (error) {
    console.error("Erro na confirmação da importação:", error);
    return NextResponse.json({ error: "Falha ao processar importação." }, { status: 500 });
  }
}
