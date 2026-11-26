# 📦 Inventário Patrimonial Mobile

Sistema web moderno, ágil e responsivo para levantamento e conferência física anual de bens patrimoniais móveis em ambientes institucionais e administrativos, operado diretamente pelo navegador de smartphones sem necessidade de instalar aplicativos de lojas (Play Store / App Store).

---

## 🚀 Principais Funcionalidades

1. **Scanner de Código de Barras Mobile-First:**
   - Acesso nativo à câmera traseira do smartphone (`facingMode: 'environment'`).
   - Leitura ágil de múltiplos padrões de códigos de barras (Code 128, Code 39, EAN-13, EAN-8, QR Code, UPC, etc.).
   - Suporte a ligar/desligar a lanterna (torch) do celular pelo navegador.
   - Feedback sonoro (bipes sintetizados com Web Audio API) e vibração tátil no aparelho (`navigator.vibrate`).
   - Prevenção contra leituras duplicadas acidentais.
   - Digitação manual com busca instantânea quando o código de barras estiver rasgado ou ilegível.

2. **Fluxo Inteligente de Identificação do Bem:**
   - **Cenário A — Bem Conhecido:** Encontrado no catálogo histórico. Exibe descrição, marca, modelo e local de origem com botão de confirmação em 1 toque.
   - **Cenário B — Bem Desconhecido:** Permite preencher a descrição na hora ou salvar com status `PENDENTE` para revisão posterior, com opção de salvar na base histórica para os próximos inventários.
   - **Cenário C — Bem Já Inventariado:** Alerta visual e sonoro de duplicidade, impedindo registros duplicados no mesmo inventário e permitindo visualizar ou editar o registro original.

3. **Módulo de Inventários Independentes:**
   - Criação por unidade, setor, fórum ou comarca.
   - Status claro (`EM_ANDAMENTO` e `FINALIZADO`).
   - Bloqueio de alterações em inventários finalizados (com opção explícita de reabertura).
   - Botão de desfazer último registro com 1 toque.
   - Dashboard com totalizadores, percentual de conclusão baseado na localidade e bens pendentes.

4. **Importação Inteligente de Planilhas Anteriores (XLSX / CSV):**
   - Upload de planilhas de inventários antigos (.xlsx, .xls, .csv).
   - Suporte a múltiplas abas.
   - Mapeamento dinâmico de colunas com detecção inteligente automática.
   - Pré-visualização das 5 primeiras linhas antes de importar.
   - Política de resolução de conflitos: atualizar dados existentes ou manter dados atuais.

5. **Exportação Profissional para Excel (.xlsx) com ExcelJS:**
   - Planilha estilizada com padrão institucional (cabeçalho azul escuro, linhas zebradas, bordas elegantes).
   - Filtros automáticos ativados.
   - Cabeçalho congelado (*freeze pane*) na rolagem.
   - Colunas ajustadas automaticamente.
   - Formatação forçada em texto para números de tombamento (preserva zeros à esquerda e alfanuméricos).
   - Nomenclatura padronizada: `Inventario_[Nome]_[Local]_[Data].xlsx`.
   - Exportação completa da base histórica de bens em Excel.

6. **Segurança e Infraestrutura Institucional:**
   - Autenticação por sessão JWT com cookies HTTP-Only seguros.
   - Senhas criptografadas com bcrypt.
   - Proteção de páginas e endpoints via Middleware do Next.js.
   - Sem cadastro público — usuários criados por administradores.
   - Suporte PWA (manifest, viewport mobile, instalação na tela inicial).
   - Fila offline local resiliente a oscilações de sinal de internet.

---

## 🛠️ Stack Tecnológica

- **Frontend:** Next.js 14 (App Router) + React 18 + TypeScript
- **Estilização:** Tailwind CSS + Lucide Icons + Sonner (Toasts)
- **Scanner:** `html5-qrcode` (ZXing engine + BarcodeDetector fallback + lanterna)
- **Banco de Dados:** PostgreSQL 16 (Produção/Docker) / SQLite (Desenvolvimento local rápido)
- **ORM:** Prisma 5.22
- **Exportação:** ExcelJS
- **Processamento de Planilhas:** SheetJS (xlsx)
- **Autenticação:** JWT + bcryptjs + cookies seguros
- **Deploy:** Docker, Docker Compose e Caddy (HTTPS automático Let's Encrypt)

---

## 💻 Como Executar Localmente (Desenvolvimento)

### Pré-requisitos
- Node.js 18+ (recomendado Node 20 ou 22)
- npm 9+

### Passo a Passo

1. **Instalar as dependências:**
   ```bash
   npm install
   ```

2. **Configurar o banco de dados local (SQLite rápido):**
   ```bash
   node ./node_modules/prisma/build/index.js db push
   node scripts/seed.js
   ```
   *O seed criará o usuário administrador padrão e 5 bens patrimoniais de demonstração.*

3. **Iniciar o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

4. **Acessar a aplicação:**
   Abra no navegador: `http://localhost:3000`

   **Credenciais padrão de acesso:**
   - **Usuário:** `admin`
   - **Senha:** `admin123`
   *(Altere a senha após o primeiro login no menu do usuário).*

---

## 🚢 Deploy em Produção na VPS Linux com Docker

A câmera do smartphone **exige conexão segura HTTPS** no Chrome e Safari móvel. O projeto inclui configuração pronta com **Caddy**, que gera e renova automaticamente certificados SSL válidos da Let's Encrypt para o seu domínio.

### 1. Clonar ou enviar o projeto para a VPS:
```bash
git clone <url-do-repositorio> /opt/inventario-patrimonial
cd /opt/inventario-patrimonial
```

### 2. Configurar o arquivo `.env`:
Crie o arquivo `.env` a partir do exemplo:
```bash
cp .env.example .env
nano .env
```

Defina as variáveis para produção:
```env
DOMAIN=inventario.seudominio.com.br
POSTGRES_USER=inventario_user
POSTGRES_PASSWORD=defina_uma_senha_forte_aqui
POSTGRES_DB=inventario_db
JWT_SECRET=gere_uma_chave_aleatoria_longa_com_32_ou_mais_caracteres
```

### 3. Apontar o DNS:
Crie um registro **A** no seu provedor de domínio apontando `inventario.seudominio.com.br` para o IP público da sua VPS.

### 4. Subir os containers:
```bash
docker compose up -d --build
```

O Caddy obterá o certificado SSL HTTPS automaticamente nas portas 80 e 443.

### 5. Executar migrações e seed no banco de produção:
```bash
docker exec -it inventario_app npx prisma db push
docker exec -it inventario_app node scripts/seed.js
```

Pronto! Acesse `https://inventario.seudominio.com.br` pelo celular.

---

## 💾 Rotinas de Backup e Restauração

### Fazer Backup Manual:
```bash
chmod +x scripts/backup.sh
./scripts/backup.sh
```
Os arquivos compactados serão salvos em `./backups/inventario_backup_YYYYMMDD_HHMMSS.sql.gz`.

### Restaurar Backup:
```bash
chmod +x scripts/restore.sh
./scripts/restore.sh ./backups/inventario_backup_20261126_160000.sql.gz
```

### Automatizar Backup Diário no Crontab da VPS:
Execute `crontab -e` e adicione a linha para rodar todo dia às 02h00 da manhã:
```cron
0 2 * * * /opt/inventario-patrimonial/scripts/backup.sh >> /var/log/inventario_backup.log 2>&1
```

---

## 📱 Dicas de Uso no Celular durante o Inventário Físico

1. **Adicionar à Tela Inicial:** No Chrome do Android, clique nos três pontinhos e selecione **"Adicionar à tela inicial"** ou **"Instalar aplicativo"** para utilizá-lo em tela cheia (estilo PWA).
2. **Ambientes com Pouca Luz:** Utilize o botão de lanterna no topo do visor do scanner para iluminar códigos de barras em locais escuros ou embaixo de mesas.
3. **Códigos Danificados:** Caso a etiqueta patrimonial esteja arranhada ou rasgada, utilize o campo de digitação rápida no rodapé do scanner para buscar pelo número do tombo.
4. **Exportação Imediata:** Ao terminar o levantamento de uma sala ou setor, clique em **Exportar Excel** no canto superior direito para gerar o relatório final formatado.
