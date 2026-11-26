#!/usr/bin/env bash
# scripts/init-vps.sh - Script de Inicialização do Banco na VPS
set -e

echo "=== Configurando Certificados e Banco de Dados na VPS ==="

# Gerar certificados SSL caso não existam
if [ ! -f certs/cert.pem ]; then
  echo "Gerando certificados SSL para acesso seguro por IP..."
  mkdir -p certs
  openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
    -keyout certs/key.pem -out certs/cert.pem \
    -subj "/CN=inventario-patrimonial"
  echo "Certificados gerados com sucesso."
fi

# Aguardar container app estar pronto
echo "Aguardando container inventario_app iniciar..."
sleep 5

# Executar migração do schema PostgreSQL usando a versão 5.22.0 do Prisma do projeto
echo "Sincronizando tabelas com Prisma (v5.22)..."
docker exec -i inventario_app node ./node_modules/prisma/build/index.js db push

# Executar Seed inicial (Admin e catálogo base)
echo "Criando usuário administrador e catálogo demonstrativo..."
docker exec -i inventario_app node scripts/seed.js

echo "Reiniciando Caddy com o novo certificado..."
docker compose restart caddy

echo "=== Configuração Concluída com Sucesso! ==="
