const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('--- Iniciando Seed do Banco de Dados ---');

  // Verificar se já existe algum admin
  const existingAdmin = await prisma.user.findFirst({
    where: { username: 'admin' },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Administrador do Sistema',
        username: 'admin',
        passwordHash: passwordHash,
        role: 'ADMIN',
      },
    });
    console.log(`✅ Usuário administrador criado com sucesso!`);
    console.log(`   Usuário: admin`);
    console.log(`   Senha:   admin123 (Altere após o primeiro acesso!)`);
  } else {
    console.log(`ℹ️ Usuário administrador já existe.`);
  }

  // Verificar se há bens de exemplo para testes iniciais
  const countAssets = await prisma.asset.count();
  if (countAssets === 0) {
    console.log('📦 Inserindo bens de catálogo para testes de demonstração...');
    await prisma.asset.createMany({
      data: [
        {
          assetNumber: '100101',
          description: 'Notebook Dell Latitude 3420 Core i5 16GB 256GB SSD',
          brand: 'Dell',
          model: 'Latitude 3420',
          category: 'Informática',
          defaultLocation: 'Gabinete - 2º Andar',
          serialNumber: 'BR559281X',
          source: 'IMPORT:inventario_inicial_demo.xlsx',
          notes: 'Entregue com fonte e mochila',
        },
        {
          assetNumber: '100102',
          description: 'Monitor Dell 24 Polegadas Full HD P2422H',
          brand: 'Dell',
          model: 'P2422H',
          category: 'Informática',
          defaultLocation: 'Gabinete - 2º Andar',
          serialNumber: 'CN0934812',
          source: 'IMPORT:inventario_inicial_demo.xlsx',
        },
        {
          assetNumber: '100103',
          description: 'Cadeira Presidente Giratória em Couro Preto',
          brand: 'Flexform',
          model: 'Tecton',
          category: 'Mobiliário',
          defaultLocation: 'Sala de Audiências',
          source: 'IMPORT:inventario_inicial_demo.xlsx',
        },
        {
          assetNumber: '100104',
          description: 'Ar-Condicionado Split 18.000 BTUs Inverter',
          brand: 'Daikin',
          model: 'EcoSwing',
          category: 'Climatização',
          defaultLocation: 'Plenário Principal',
          source: 'IMPORT:inventario_inicial_demo.xlsx',
        },
        {
          assetNumber: '100105',
          description: 'Mesa Diretor em L MDF Carvalho 1.80m',
          brand: 'Kappesberg',
          model: 'Diretoria Executiva',
          category: 'Mobiliário',
          defaultLocation: 'Secretaria Geral',
          source: 'IMPORT:inventario_inicial_demo.xlsx',
        },
      ],
    });
    console.log('✅ 5 bens de referência inseridos.');
  }

  console.log('--- Seed finalizado com sucesso ---');
}

main()
  .catch((e) => {
    console.error('Erro no seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
