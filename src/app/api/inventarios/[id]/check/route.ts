import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// POST /api/inventarios/[id]/check - Conferência rápida de bem escaneado/digitado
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
        { error: "Este inventário está finalizado. Reabra-o para conferir itens." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawCode = String(body.assetNumber || "").trim();
    const currentLocation = body.currentLocation ? String(body.currentLocation).trim() : null;

    if (!rawCode) {
      return NextResponse.json({ error: "Número do tombamento é obrigatório." }, { status: 400 });
    }

    // 1. Buscar no inventário atual
    const record = await prisma.inventoryRecord.findUnique({
      where: {
        unique_inventory_asset: {
          inventoryId: params.id,
          assetNumber: rawCode,
        },
      },
      include: {
        recorder: {
          select: { name: true, username: true },
        },
      },
    });

    // 1.1 Se encontrou no inventário e estava PENDENTE -> Conferir com sucesso!
    if (record && record.status === "PENDENTE") {
      const updated = await prisma.inventoryRecord.update({
        where: { id: record.id },
        data: {
          status: "CONFERIDO",
          location: currentLocation || record.location || inventory.location,
          recordedAt: new Date(),
          recordedBy: session.userId,
        },
        include: {
          recorder: {
            select: { name: true, username: true },
          },
        },
      });

      return NextResponse.json({
        result: "CONFERIDO",
        message: `Bem ${rawCode} conferido com sucesso!`,
        record: updated,
      });
    }

    // 1.2 Se já foi conferido anteriormente neste inventário
    if (record && (record.status === "CONFERIDO" || record.status === "NAO_LISTADO")) {
      return NextResponse.json({
        result: "JA_CONFERIDO",
        message: `O tombo ${rawCode} já foi conferido anteriormente!`,
        record,
      });
    }

    // 2. Não encontrado no inventário da unidade -> Buscar na base geral de referência (Catálogo)
    const knownAsset = await prisma.asset.findUnique({
      where: { assetNumber: rawCode },
    });

    return NextResponse.json({
      result: "NAO_LISTADO",
      assetNumber: rawCode,
      message: `Tombamento ${rawCode} não consta na relação oficial desta unidade.`,
      knownAsset: knownAsset
        ? {
            assetNumber: knownAsset.assetNumber,
            description: knownAsset.description,
            brand: knownAsset.brand,
            model: knownAsset.model,
            defaultLocation: knownAsset.defaultLocation,
          }
        : null,
    });
  } catch (error) {
    console.error("Erro na conferência rápida:", error);
    return NextResponse.json({ error: "Erro ao processar conferência do bem." }, { status: 500 });
  }
}
