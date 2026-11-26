#!/usr/bin/env bash
# scripts/backup.sh - Script de Backup do Banco PostgreSQL
set -e

BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="inventario_backup_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "Iniciando backup do banco de dados..."
docker exec -t inventario_postgres pg_dump -U inventario_user -d inventario_db | gzip > "${BACKUP_DIR}/${FILENAME}"

echo "✅ Backup realizado com sucesso em: ${BACKUP_DIR}/${FILENAME}"
echo "Tamanho do arquivo: $(du -h "${BACKUP_DIR}/${FILENAME}" | cut -f1)"

# Manter apenas os últimos 14 backups para poupar espaço
find "${BACKUP_DIR}" -name "inventario_backup_*.sql.gz" -mtime +14 -exec rm {} \;
echo "Backups antigos (>14 dias) expurgados."
