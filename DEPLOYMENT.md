# Deployment Guide

Este guia fornece instruções detalhadas para fazer o deployment da aplicação em diferentes ambientes.

## Pré-requisitos

- Docker 20.10+
- Docker Compose 2.0+
- Node.js 18+ (para desenvolvimento local)
- Make (opcional, para usar comandos simplificados)

## Quick Start

### Usando Make (Recomendado)

```bash
# Instalar dependências
make install

# Iniciar todos os serviços
make start

# Verificar status
make status

# Executar testes
make test

# Parar serviços
make stop
```

### Usando Scripts Diretamente

```bash
# Tornar scripts executáveis
chmod +x start-services.sh test-all.sh setup-kafka-connect.sh

# Iniciar serviços
./start-services.sh

# Executar testes
./test-all.sh
```

## Deployment Passo a Passo

### 1. Preparação do Ambiente

```bash
# Clonar repositório
git clone <repository-url>
cd ecommerce-microservices

# Criar arquivos de ambiente
cp product-service/.env.example product-service/.env
cp sale-service/.env.example sale-service/.env
```

### 2. Configuração da Infraestrutura

```bash
# Iniciar serviços de infraestrutura
docker-compose up -d postgres zookeeper kafka schema-registry

# Aguardar inicialização (30-60 segundos)
sleep 60

# Iniciar Kafka Connect e KSQL
docker-compose up -d kafka-connect ksqldb-server ksqldb-cli
```

### 3. Configuração do CDC (Change Data Capture)

```bash
# Aguardar Kafka Connect estar pronto
while ! curl -f http://localhost:8083/connectors; do sleep 5; done

# Configurar CDC
./setup-kafka-connect.sh
```

### 4. Deploy dos Microserviços

#### Opção A: Desenvolvimento Local

```bash
# Product Service
cd product-service
npm install
npm run start:dev &

# Sale Service
cd sale-service
npm install
npm run start:dev &
```

#### Opção B: Produção com Docker

```bash
# Build das imagens
docker build -t product-service ./product-service
docker build -t sale-service ./sale-service

# Executar containers
docker run -d --name product-service -p 3001:3001 --network ecommerce_default product-service
docker run -d --name sale-service -p 3002:3002 --network ecommerce_default sale-service
```

## Configuração de Ambiente

### Variáveis de Ambiente

#### Product Service (.env)
```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=ecommerce
KAFKA_BROKERS=localhost:9092
KSQL_URL=http://localhost:8088
```

#### Sale Service (.env)
```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=ecommerce
KAFKA_BROKERS=localhost:9092
PRODUCT_SERVICE_URL=http://localhost:3001
```

### Configuração para Produção

Para produção, ajuste as seguintes configurações:

1. **Banco de Dados**: Use um PostgreSQL gerenciado
2. **Kafka**: Use um cluster Kafka gerenciado (ex: Confluent Cloud)
3. **Secrets**: Use um gerenciador de secrets
4. **Monitoring**: Configure logs e métricas
5. **Load Balancer**: Configure um load balancer para os microserviços

## Verificação do Deployment

### 1. Health Checks

```bash
# Verificar Product Service
curl http://localhost:3001/products

# Verificar Sale Service
curl http://localhost:3002/sales

# Verificar Kafka Connect
curl http://localhost:8083/connectors

# Verificar KSQL
curl http://localhost:8088/info
```

### 2. Teste Funcional

```bash
# Criar uma venda
curl -X POST http://localhost:3002/sales \
  -H "Content-Type: application/json" \
  -d '{
    "productId": 1,
    "quantity": 1,
    "customerEmail": "test@example.com"
  }'

# Verificar atualização do estoque
curl http://localhost:3001/products/1
```

### 3. Monitoramento

```bash
# Logs dos containers
docker-compose logs -f

# Tópicos Kafka
docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

# Mensagens Kafka
docker exec kafka kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic postgres.public.sale \
  --from-beginning
```

## Troubleshooting

### Problemas Comuns

#### 1. Kafka Connect não conecta ao PostgreSQL

```bash
# Verificar se PostgreSQL está acessível
docker exec kafka-connect ping postgres

# Verificar logs do Kafka Connect
docker logs kafka-connect
```

#### 2. KSQL não consegue criar streams

```bash
# Verificar se os tópicos existem
docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

# Verificar logs do KSQL
docker logs ksqldb-server
```

#### 3. Microserviços não conseguem conectar ao banco

```bash
# Verificar conectividade
docker exec product-service ping postgres

# Verificar variáveis de ambiente
docker exec product-service env | grep DB_
```

### Comandos de Debug

```bash
# Verificar status de todos os containers
docker-compose ps

# Logs específicos
docker-compose logs postgres
docker-compose logs kafka
docker-compose logs kafka-connect
docker-compose logs ksqldb-server

# Reiniciar serviços específicos
docker-compose restart kafka-connect
docker-compose restart ksqldb-server

# Limpar e reiniciar tudo
docker-compose down -v
docker-compose up -d
```

## Backup e Restore

### Backup do PostgreSQL

```bash
# Backup
docker exec postgres_db pg_dump -U postgres ecommerce > backup.sql

# Restore
docker exec -i postgres_db psql -U postgres ecommerce < backup.sql
```

### Backup dos Tópicos Kafka

```bash
# Listar tópicos
docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

# Backup de mensagens (exemplo)
docker exec kafka kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic postgres.public.sale \
  --from-beginning > sale_messages_backup.json
```

## Scaling

### Horizontal Scaling

Para escalar horizontalmente:

1. **Microserviços**: Execute múltiplas instâncias atrás de um load balancer
2. **Kafka**: Configure múltiplas partições nos tópicos
3. **PostgreSQL**: Configure read replicas

### Exemplo com Docker Compose

```yaml
version: '3.8'
services:
  product-service:
    image: product-service
    deploy:
      replicas: 3
    ports:
      - "3001-3003:3001"
    
  sale-service:
    image: sale-service
    deploy:
      replicas: 3
    ports:
      - "3004-3006:3002"
```

## Monitoramento em Produção

### Métricas Recomendadas

1. **Aplicação**:
   - Latência das APIs
   - Taxa de erro
   - Throughput de vendas

2. **Kafka**:
   - Lag do consumer
   - Throughput de mensagens
   - Partições por tópico

3. **PostgreSQL**:
   - Conexões ativas
   - Query performance
   - Tamanho do banco

### Ferramentas Sugeridas

- **Prometheus + Grafana**: Métricas e dashboards
- **ELK Stack**: Logs centralizados
- **Jaeger**: Distributed tracing
- **Kafka Manager**: Monitoramento do Kafka