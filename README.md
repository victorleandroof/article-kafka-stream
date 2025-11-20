# E-commerce Microservices com Kafka e PostgreSQL

Este projeto implementa uma arquitetura de microserviços para e-commerce usando NestJS, PostgreSQL, Kafka e KSQL para comunicação em tempo real e gerenciamento de estoque.

## Arquitetura

### Microserviços
- **Product Service** (Porta 3001): Gerencia produtos e consulta estoque em tempo real via KSQL
- **Sale Service** (Porta 3002): Processa vendas e integra com o serviço de produtos

### Tecnologias
- **NestJS**: Framework Node.js para construção de microserviços
- **PostgreSQL**: Banco de dados principal
- **Kafka**: Message broker para comunicação assíncrona
- **KSQL**: Stream processing para consultas em tempo real
- **Debezium**: Change Data Capture (CDC) para PostgreSQL
- **Docker**: Containerização dos serviços

## Funcionalidades

### Product Service
- ✅ Listagem de produtos com estoque em tempo real
- ✅ Consulta individual de produto
- ✅ Reserva e liberação de estoque
- ✅ Integração com KSQL para dados em tempo real
- ✅ Fallback para dados do banco quando KSQL não está disponível

### Sale Service
- ✅ Criação de vendas com validação de estoque
- ✅ Processamento transacional com rollback
- ✅ Simulação de pagamento
- ✅ Atualização automática de estoque via CDC

## Pré-requisitos

- Docker e Docker Compose
- Node.js 18+ (para desenvolvimento local)
- npm ou yarn

## Instalação e Execução

### 1. Clonar o repositório e iniciar a infraestrutura

```bash
# Iniciar todos os serviços de infraestrutura
docker-compose up -d

# Aguardar todos os serviços estarem prontos (pode levar alguns minutos)
```

### 2. Configurar Kafka Connect para CDC

```bash
# Tornar o script executável
chmod +x setup-kafka-connect.sh

# Executar configuração do CDC
./setup-kafka-connect.sh
```

### 3. Instalar dependências e iniciar os microserviços

```bash
# Product Service
cd product-service
npm install
cp .env.example .env
npm run start:dev

# Em outro terminal - Sale Service
cd sale-service
npm install
cp .env.example .env
npm run start:dev
```

## Testando a Aplicação

### 1. Listar produtos
```bash
curl http://localhost:3001/products
```

### 2. Consultar produto específico
```bash
curl http://localhost:3001/products/1
```

### 3. Criar uma venda
```bash
curl -X POST http://localhost:3002/sales \
  -H "Content-Type: application/json" \
  -d '{
    "productId": 1,
    "quantity": 2,
    "customerEmail": "customer@example.com"
  }'
```

### 4. Listar vendas
```bash
curl http://localhost:3002/sales
```

## Executando Testes

### Product Service
```bash
cd product-service
npm test
npm run test:cov  # Para coverage
```

### Sale Service
```bash
cd sale-service
npm test
npm run test:cov  # Para coverage
```

## Fluxo de Funcionamento

1. **Venda Criada**: Sale Service valida produto e estoque
2. **Reserva de Estoque**: Estoque é reservado temporariamente
3. **Processamento**: Pagamento é processado (simulado)
4. **Confirmação**: Venda é marcada como completada no banco
5. **CDC**: Debezium captura mudança na tabela `sale`
6. **Kafka**: Evento é enviado para tópico Kafka
7. **KSQL**: Stream processa evento em tempo real
8. **Atualização**: Product Service recebe evento e atualiza estoque
9. **Consulta**: Próximas consultas mostram estoque atualizado via KSQL

## Monitoramento

### Kafka Topics
```bash
# Listar tópicos
docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

# Consumir mensagens de um tópico
docker exec kafka kafka-console-consumer --bootstrap-server localhost:9092 --topic postgres.public.sale --from-beginning
```

### KSQL Queries
```bash
# Conectar ao KSQL CLI
docker exec -it ksqldb-cli ksql http://ksqldb-server:8088

# Listar streams
SHOW STREAMS;

# Consultar dados em tempo real
SELECT * FROM stock_stream EMIT CHANGES;
```

### Logs dos Microserviços
```bash
# Product Service logs
cd product-service && npm run start:dev

# Sale Service logs
cd sale-service && npm run start:dev
```

## Estrutura do Projeto

```
├── docker-compose.yml              # Infraestrutura completa
├── init.sql                       # Schema inicial do PostgreSQL
├── setup-kafka-connect.sh         # Script de configuração CDC
├── kafka-connect-config/          # Configurações do Kafka Connect
├── product-service/               # Microserviço de Produtos
│   ├── src/
│   │   ├── product/              # Módulo de produtos
│   │   ├── stock/                # Módulo de estoque
│   │   └── kafka/                # Integração Kafka/KSQL
│   └── package.json
├── sale-service/                  # Microserviço de Vendas
│   ├── src/
│   │   ├── sale/                 # Módulo de vendas
│   │   └── kafka/                # Integração Kafka
│   └── package.json
└── README.md
```

## Troubleshooting

### Kafka Connect não está funcionando
```bash
# Verificar status do conector
curl http://localhost:8083/connectors/postgres-source-connector/status

# Reiniciar conector
curl -X POST http://localhost:8083/connectors/postgres-source-connector/restart
```

### KSQL não está respondendo
```bash
# Verificar logs do KSQL
docker logs ksqldb-server

# Reiniciar KSQL
docker-compose restart ksqldb-server
```

### Banco de dados não conecta
```bash
# Verificar se PostgreSQL está rodando
docker logs postgres_db

# Testar conexão
docker exec -it postgres_db psql -U postgres -d ecommerce -c "SELECT NOW();"
```

## Próximos Passos

- [ ] Implementar autenticação e autorização
- [ ] Adicionar métricas e observabilidade
- [ ] Implementar circuit breaker
- [ ] Adicionar cache Redis
- [ ] Implementar saga pattern para transações distribuídas
- [ ] Adicionar testes de integração
- [ ] Implementar deployment com Kubernetes