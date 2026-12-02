import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAssetNumberVariants } from "@/lib/asset-utils";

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
      const variants = getAssetNumberVariants(q);
      whereClause.OR = [
        { assetNumber: { in: variants } },
        { assetNumber: { contains: q } },
        { description: { contains: q } },
        { location: { contains: q } },
        { notes: { contains: q } },
      ];
    }

    if (status && status !== "ALL") {
      whereClause.status = status;
    }

    const records = await prisma.inventoryRecord.findMany({
      where: whereClause,
      orderBy: [
        { status: "asc" },
        { recordedAt: "desc" },
      ],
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

// POST /api/inventarios/[id]/records - Registrar ou cadastrar bem não listado no inventário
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
    } = body;

    const trimmedTombo = String(assetNumber || "").trim();
    if (!trimmedTombo) {
      return NextResponse.json(
        { error: "O número do tombamento é obrigatório." },
        { status: 400 }
      );
    }

    const finalDescription = String(description || "").trim();
    if (!finalDescription) {
      return NextResponse.json(
        { error: "A descrição do bem (o que é) é obrigatória." },
        { status: 400 }
      );
    }

    // Verificar se já existe neste inventário considerando variantes de zeros à esquerda
    const variants = getAssetNumberVariants(trimmedTombo);
    const existingInInventory = await prisma.inventoryRecord.findFirst({
      where: {
        inventoryId: params.id,
        assetNumber: { in: variants },
      },
    });

    if (existingInInventory) {
      // Se estava pendente, atualiza para CONFERIDO
      if (existingInInventory.status === "PENDENTE") {
        const updated = await prisma.inventoryRecord.update({
          where: { id: existingInInventory.id },
          data: {
            description: finalDescription || existingInInventory.description,
            location: location?.trim() || existingInInventory.location,
            notes: notes?.trim() || existingInInventory.notes,
            status: "CONFERIDO",
            recordedAt: new Date(),
            recordedBy: session.userId,
          },
        });
        return NextResponse.json({ success: true, record: updated });
      }

      return NextResponse.json(
        {
          error: "Este bem já foi registrado neste inventário.",
          code: "ALREADY_REGISTERED",
          existingRecord: existingInInventory,
        },
        { status: 409 }
      );
    }

    // Criar novo registro (normalmente NAO_LISTADO / excedente)
    const finalStatus = inputStatus || "NAO_LISTADO";

    const record = await prisma.inventoryRecord.create({
      data: {
        inventoryId: params.id,
        assetNumber: trimmedTombo,
        description: finalDescription,
        brand: brand?.trim() || null,
        model: model?.trim() || null,
        serialNumber: serialNumber?.trim() || null,
        location: location?.trim() || inventory.location || null,
        status: finalStatus,
        notes: notes ? notes.trim() : null,
        recordedAt: new Date(),
        recordedBy: session.userId,
      },
    });

    return NextResponse.json({ success: true, record }, { status: 201 });
  } catch (error) {
    console.error("Erro ao registrar bem:", error);
    return NextResponse.json({ error: "Erro ao salvar registro no inventário." }, { status: 500 });
  }
}

// DELETE /api/inventarios/[id]/records - Limpar lista de equipamentos do inventário
export async function DELETE(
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
        { error: "Inventário finalizado. Reabra-o antes de limpar a lista." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "ALL";

    const whereClause: Record<string, unknown> = {
      inventoryId: params.id,
    };

    if (scope === "PENDENTE") {
      whereClause.status = "PENDENTE";
    }

    const result = await prisma.inventoryRecord.deleteMany({
      where: whereClause,
    });

    return NextResponse.json({
      success: true,
      deletedCount: result.count,
    });
  } catch (error) {
    console.error("Erro ao limpar registros do inventário:", error);
    return NextResponse.json(
      { error: "Erro ao limpar a lista de equipamentos." },
      { status: 500 }
    );
  }
}
