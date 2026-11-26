import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/inventarios/[id]/records - Listar registros do inventário
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const status = searchParams.get("status") || "ALL";

  try {
    const whereClause: Record<string, unknown> = {
      inventoryId: params.id,
    };

    if (q) {
      whereClause.OR = [
        { assetNumber: { contains: q } },
        { description: { contains: q } },
      ];
    }

    if (status && status !== "ALL") {
      whereClause.status = status;
    }

    const records = await prisma.inventoryRecord.findMany({
      where: whereClause,
      orderBy: { recordedAt: "desc" },
      include: {
        recorder: {
          select: { id: true, name: true, username: true },
        },
      },
    });

    return NextResponse.json({ records });
  } catch (error) {
    console.error("Erro ao buscar registros:", error);
    return NextResponse.json({ error: "Erro ao buscar registros." }, { status: 500 });
  }
}

// POST /api/inventarios/[id]/records - Registrar bem no inventário
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    // Verificar se o inventário está finalizado
    const inventory = await prisma.inventory.findUnique({
      where: { id: params.id },
    });

    if (!inventory) {
      return NextResponse.json({ error: "Inventário não encontrado." }, { status: 404 });
    }

    if (inventory.status === "FINALIZADO") {
      return NextResponse.json(
        { error: "Inventário finalizado. Reabra-o para registrar novos itens." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      assetNumber,
      description,
      brand,
      model,
      serialNumber,
      location,
      status: inputStatus,
      notes,
      updateHistoricalBase,
    } = body;

    const trimmedTombo = String(assetNumber || "").trim();
    if (!trimmedTombo) {
      return NextResponse.json(
        { error: "O número do tombamento é obrigatório." },
        { status: 400 }
      );
    }

    // CENÁRIO C: Verificar se já está registrado neste inventário
    const existingInInventory = await prisma.inventoryRecord.findUnique({
      where: {
        unique_inventory_asset: {
          inventoryId: params.id,
          assetNumber: trimmedTombo,
        },
      },
    });

    if (existingInInventory) {
      return NextResponse.json(
        {
          error: "Este bem já foi registrado neste inventário.",
          code: "ALREADY_REGISTERED",
          existingRecord: existingInInventory,
        },
        { status: 409 }
      );
    }

    // Buscar se existe na base histórica (Catálogo)
    const knownAsset = await prisma.asset.findUnique({
      where: { assetNumber: trimmedTombo },
    });

    const finalDescription = (description || "").trim() || (knownAsset ? knownAsset.description : "Descrição pendente");
    const isPending = !description?.trim() && !knownAsset;

    let finalStatus = inputStatus || (knownAsset ? "IDENTIFICADO" : isPending ? "PENDENTE" : "MANUAL");

    // Criar o registro
    const record = await prisma.inventoryRecord.create({
      data: {
        inventoryId: params.id,
        assetId: knownAsset ? knownAsset.id : null,
        assetNumber: trimmedTombo,
        description: finalDescription,
        brand: brand?.trim() || knownAsset?.brand || null,
        model: model?.trim() || knownAsset?.model || null,
        serialNumber: serialNumber?.trim() || knownAsset?.serialNumber || null,
        location: location?.trim() || inventory.location || null,
        status: finalStatus,
        notes: notes ? notes.trim() : null,
        recordedBy: session.userId,
      },
    });

    // Se o usuário solicitou salvar na base histórica ou se for novo com descrição válida
    if (updateHistoricalBase && finalDescription && !isPending) {
      if (knownAsset) {
        // Atualizar se desejado
        await prisma.asset.update({
          where: { id: knownAsset.id },
          data: {
            description: finalDescription,
            brand: brand?.trim() || knownAsset.brand,
            model: model?.trim() || knownAsset.model,
            serialNumber: serialNumber?.trim() || knownAsset.serialNumber,
            defaultLocation: location?.trim() || knownAsset.defaultLocation,
          },
        });
      } else {
        // Inserir novo bem na base histórica
        await prisma.asset.create({
          data: {
            assetNumber: trimmedTombo,
            description: finalDescription,
            brand: brand?.trim() || null,
            model: model?.trim() || null,
            serialNumber: serialNumber?.trim() || null,
            defaultLocation: location?.trim() || inventory.location || null,
            source: "INVENTARIO_APP",
            notes: notes ? notes.trim() : null,
          },
        });
      }
    }

    return NextResponse.json({ success: true, record }, { status: 201 });
  } catch (error) {
    console.error("Erro ao registrar bem:", error);
    return NextResponse.json({ error: "Erro ao salvar registro no inventário." }, { status: 500 });
  }
}
