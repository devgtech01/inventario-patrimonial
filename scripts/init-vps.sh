#!/usr/bin/env bash
# scripts/init-vps.sh - Script de Inicialização do Banco na VPS
set -e

echo "=== Inicializando Banco de Dados na VPS ==="

# Aguardar container app estar pronto
echo "Aguardando container inventario_app iniciar..."
sleep 5

# Executar migração do schema PostgreSQL usando a versão 5.22.0 do Prisma do projeto
echo "Sincronizando tabelas com Prisma (v5.22)..."
docker exec -i inventario_app node ./node_modules/prisma/build/index.js db push

# Executar Seed inicial (Admin e catálogo base)
echo "Criando usuário administrador e catálogo demonstrativo..."
docker exec -i inventario_app node scripts/seed.js

echo "=== Configuração Concluída com Sucesso! ==="
