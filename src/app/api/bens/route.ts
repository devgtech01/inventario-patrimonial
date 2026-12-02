import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// GET /api/bens - Listar catálogo histórico com paginação e busca
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = parseInt(searchParams.get("limit") || "50", 10);
  const skip = (page - 1) * limit;

  try {
    const whereClause: Record<string, unknown> = {};
    if (q) {
      whereClause.OR = [
        { assetNumber: { contains: q } },
        { description: { contains: q } },
        { brand: { contains: q } },
        { model: { contains: q } },
        { defaultLocation: { contains: q } },
      ];
    }

    const [total, assets] = await Promise.all([
      prisma.asset.count({ where: whereClause }),
      prisma.asset.findMany({
        where: whereClause,
        orderBy: { updatedAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      assets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Erro ao listar catálogo de bens:", error);
    return NextResponse.json({ error: "Erro ao listar catálogo." }, { status: 500 });
  }
}

// POST /api/bens - Cadastrar bem manualmente no catálogo histórico
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { assetNumber, description, category, brand, model, serialNumber, defaultLocation, notes } = body;

    const trimmedTombo = String(assetNumber || "").trim();
    if (!trimmedTombo) {
      return NextResponse.json(
        { error: "O número de tombamento é obrigatório." },
        { status: 400 }
      );
    }

    if (!description || !description.trim()) {
      return NextResponse.json(
        { error: "A descrição do bem é obrigatória." },
        { status: 400 }
      );
    }

    // Verificar se já existe no catálogo
    const existing = await prisma.asset.findUnique({
      where: { assetNumber: trimmedTombo },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Já existe um bem com este número de tombamento no catálogo." },
        { status: 409 }
      );
    }

    const asset = await prisma.asset.create({
      data: {
        assetNumber: trimmedTombo,
        description: description.trim(),
        category: category ? category.trim() : null,
        brand: brand ? brand.trim() : null,
        model: model ? model.trim() : null,
        serialNumber: serialNumber ? serialNumber.trim() : null,
        defaultLocation: defaultLocation ? defaultLocation.trim() : null,
        notes: notes ? notes.trim() : null,
        source: "MANUAL",
      },
    });

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    console.error("Erro ao cadastrar bem:", error);
    return NextResponse.json({ error: "Erro ao cadastrar bem." }, { status: 500 });
  }
}

// DELETE /api/bens - Limpar catálogo de bens patrimoniais
export async function DELETE(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const result = await prisma.asset.deleteMany({});
    return NextResponse.json({
      success: true,
      deletedCount: result.count,
    });
  } catch (error) {
    console.error("Erro ao limpar catálogo de bens:", error);
    return NextResponse.json(
      { error: "Erro ao limpar catálogo de bens." },
      { status: 500 }
    );
  }
}
