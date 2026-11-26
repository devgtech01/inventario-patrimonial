# 🚀 Guia de Deploy na VPS Ubuntu 24.04 (Sem Domínio e Sem Interferir nos Sites Existentes)

Este guia foi elaborado sob medida para o seu cenário:
1. **Você já possui sites rodando na VPS** (as portas 80 e 443 e seus bancos de dados existentes **NÃO serão tocados nem interferidos**).
2. **Você NÃO tem domínio próprio registrado** (acesso direto pelo endereço IP da sua VPS).
3. **Câmera do celular:** Os navegadores mobile (Chrome/Safari) **exigem HTTPS** para liberar a câmera. Configuramos um proxy Caddy na porta isolada `8443` com certificado TLS automático para que a câmera funcione no smartphone sem conflitar com nada na sua VPS.

---

## 📋 Resumo da Estrutura Isolada

- **Porta Web:** `8443` (HTTPS)
- **Portas 80 e 443 da VPS:** **Livres** (mantidas para os seus outros sites).
- **Banco PostgreSQL da aplicação:** Roda 100% isolado na rede interna do Docker (sem expor a porta 5432 no host, logo **não interfere** em nenhum PostgreSQL ou MySQL já instalado na VPS).

---

## 🛠️ Passo a Passo de Instalação na VPS

### 1. Conectar na sua VPS via SSH
No seu terminal local (PowerShell ou Bash):
```bash
ssh usuario@SEU_IP_DA_VPS
```

---

### 2. Liberar a Porta 8443 no Firewall do Ubuntu (UFW)
Para permitir que o seu celular consiga se conectar na porta 8443:
```bash
sudo ufw allow 8443/tcp
sudo ufw reload
```
*(Se você usa provedor em nuvem como Oracle Cloud, AWS, GCP ou Azure, lembre-se também de liberar a porta de entrada TCP 8443 no painel de regras de rede/Security List do provedor).*

---

### 3. Copiar os Arquivos da Aplicação para a VPS

Você pode enviar os arquivos do projeto para a VPS de duas maneiras simples:

#### Opção A: Compactar e enviar via SCP (Mais rápido)
No seu computador local (onde o projeto está desenvolvido):
```bash
# No diretório da aplicação:
tar --exclude="node_modules" --exclude=".next" --exclude="dev.db" -czvf inventario.tar.gz .
scp inventario.tar.gz usuario@SEU_IP_DA_VPS:/home/usuario/
```

Na VPS:
```bash
mkdir -p /opt/inventario-patrimonial
sudo tar -xzvf ~/inventario.tar.gz -C /opt/inventario-patrimonial
cd /opt/inventario-patrimonial
sudo chown -R $USER:$USER /opt/inventario-patrimonial
```

#### Opção B: Via Git (Se você tiver o código em repositório privado)
Na VPS:
```bash
git clone <URL_DO_REPOSITORIO> /opt/inventario-patrimonial
cd /opt/inventario-patrimonial
```

---

### 4. Configurar as Variáveis de Ambiente (.env)
Dentro da pasta `/opt/inventario-patrimonial` na VPS:
```bash
cp .env.example .env
nano .env
```

Edite as senhas e chaves para produção:
```env
# Porta HTTPS isolada
HTTPS_PORT=8443

# Credenciais do banco interno do Docker
POSTGRES_USER=inventario_user
POSTGRES_PASSWORD=defina_uma_senha_forte_aqui_123
POSTGRES_DB=inventario_db

# Chave JWT forte (digite qualquer sequência aleatória de 32+ caracteres)
JWT_SECRET=super_chave_secreta_jwt_inventario_32_chars_minimo

NODE_ENV=production
```
*Pressione `Ctrl + O` para salvar e `Ctrl + X` para sair do nano.*

---

### 5. Subir os Containers Docker
Certifique-se de que o Docker e o Docker Compose estão instalados no Ubuntu:
```bash
docker --version
docker compose version
```
*(Se não tiver instalado, instale com: `sudo apt update && sudo apt install -y docker.io docker-compose-v2`)*

Agora, inicie a aplicação com:
```bash
docker compose up -d --build
```
O Docker irá:
1. Baixar o PostgreSQL 16 e criar o volume persistente.
2. Compilar a aplicação Next.js no container isolado.
3. Iniciar o Caddy ouvindo exclusivamente na porta `8443`.

Verifique se os containers estão rodando:
```bash
docker compose ps
```
Você deverá ver `inventario_app`, `inventario_postgres` e `inventario_caddy` com status **Up**.

---

### 6. Inicializar o Banco e Criar o Usuário Administrador
Execute o script automático que preparamos:
```bash
chmod +x scripts/init-vps.sh
./scripts/init-vps.sh
```

Esse comando irá:
- Sincronizar as tabelas no PostgreSQL (`prisma db push`).
- Criar o usuário administrador padrão (`admin` / `admin123`).
- Inserir os bens de exemplo no catálogo de demonstração.

---

## 📱 Como Acessar e Usar pelo Celular

1. No navegador do seu celular (Chrome recomendado no Android, Safari no iOS), digite:
   ```text
   https://SEU_IP_DA_VPS:8443
   ```
   *(Substitua `SEU_IP_DA_VPS` pelo endereço IP real da sua VPS, exemplo: `https://192.168.1.50:8443` ou `https://144.22.33.44:8443`).*

2. **Aviso de Certificado de Segurança:**
   - Como você está acessando diretamente pelo IP (sem domínio), o navegador exibirá uma tela de aviso: *"Sua conexão não é particular"* ou *"Não seguro"*.
   - Clique em **"Avançado"** (ou "Detalhes") e depois em **"Ir para SEU_IP (não seguro)"**.
   - Isso é feito **apenas uma vez** no celular.

3. **Login:**
   - **Usuário:** `admin`
   - **Senha:** `admin123`

4. **Permissão da Câmera:**
   - Abra qualquer inventário e clique em **"Escanear Bem com Câmera"**.
   - O navegador solicitará: *"Permitir que este site use a câmera?"*.
   - Clique em **Permitir**.
   - A câmera traseira abrirá imediatamente com mira laser, lanterna e leitura instantânea de códigos de barras!

5. **Dica (Instalar como App PWA no Celular):**
   - No Chrome do celular, toque nos 3 pontinhos no canto superior direito e selecione **"Adicionar à tela inicial"** ou **"Instalar aplicativo"**.
   - Ele criará um ícone na gaveta de aplicativos do celular e abrirá em tela cheia sem barras de navegação!

---

## 🛑 Como Não Afetar Seus Outros Sites

| Componente | Configuração Aplicada | Garantia de Não Interferência |
| :--- | :--- | :--- |
| **Porta Web** | `8443` (TCP) | Suas portas `80` e `443` continuam 100% livres para o Nginx/Apache dos seus sites. |
| **Banco de Dados** | Docker Network interna | O PostgreSQL roda sem expor portas no host, sem conflito com MySQL ou Postgres da VPS. |
| **Processos** | Containers isolados | CPU e memória controlados, sem pacotes instalados na raiz do Ubuntu. |

---

## 🔄 Manutenção e Comandos Úteis

- **Ver logs em tempo real:**
  ```bash
  docker compose logs -f app
  ```
- **Fazer backup do banco:**
  ```bash
  chmod +x scripts/backup.sh
  ./scripts/backup.sh
  ```
- **Parar a aplicação temporariamente:**
  ```bash
  docker compose down
  ```
- **Reiniciar a aplicação:**
  ```bash
  docker compose restart
  ```
