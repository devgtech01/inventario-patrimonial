#!/usr/bin/env bash
# scripts/restore.sh - Script de Restauração de Backup do PostgreSQL
set -e

if [ -z "$1" ]; then
    echo "Uso: ./scripts/restore.sh <caminho_do_arquivo.sql.gz>"
    exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "Erro: Arquivo '${BACKUP_FILE}' não encontrado."
    exit 1
fi

echo "⚠️  ATENÇÃO: Isso irá sobrescrever os dados atuais do banco 'inventario_db'."
read -p "Deseja continuar? (s/N): " CONFIRM
if [[ ! "$CONFIRM" =~ ^[sS]$ ]]; then
    echo "Operação cancelada."
    exit 0
fi

echo "Restaurando banco de dados a partir de ${BACKUP_FILE}..."
gunzip -c "${BACKUP_FILE}" | docker exec -i inventario_postgres psql -U inventario_user -d inventario_db

echo "✅ Restauração finalizada com sucesso!"
