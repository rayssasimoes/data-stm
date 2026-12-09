# DataSTM - Plataforma Web Cívica dos Políticos de Santarém-PA

Plataforma web mobile-first (informativa e apartidária) para organizar dados públicos oficiais sobre os políticos municipais de Santarém-PA (Prefeito, Vice-Prefeito e 23 Vereadores).

## Arquitetura (Versão 1)
1. **ETL (`etl/`)**: scripts em Python que coletam, limpam e salvam dados oficiais.
2. **Banco de Dados (`database/`)**: PostgreSQL 16 rodando localmente via Docker.
3. **Backend (`backend/`)**: API REST em Node.js + TypeScript para consultas públicas.
4. **Frontend (`frontend/`)**: interface Web Mobile-First (PWA).

## Como iniciar o ambiente local

Antes da primeira execução, crie o arquivo `.env` a partir do exemplo, caso ele ainda não exista, e ajuste as credenciais:

```powershell
Copy-Item .env.example .env
```

Com o Docker Desktop aberto, use dois terminais:

1. No terminal da raiz do projeto, inicie o PostgreSQL e o backend:

   ```bash
   docker compose up -d
   ```

2. No segundo terminal, dentro da pasta `frontend`, inicie o Vite:

   ```bash
   npm run dev
   ```

O frontend acessa a API em `http://localhost:3001/api`. Para confirmar que o backend conectou ao banco, abra `http://localhost:3001/api/health`.

As mensagens de inicialização do backend e do banco podem ser acompanhadas nos logs:

```bash
docker compose logs -f backend postgres
```

O código em `backend/src` é montado no container e recarregado durante o desenvolvimento. Se alterar o `Dockerfile` ou as dependências do backend, reconstrua a imagem com `docker compose up -d --build`.

Para parar os containers sem apagar os dados persistidos do banco, execute na raiz:

```bash
docker compose down
```