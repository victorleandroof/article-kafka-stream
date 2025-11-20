#!/bin/bash

echo "🔧 Setting up Kafka Connect and CDC..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Função para aguardar serviço estar pronto
wait_for_service() {
    local service_name=$1
    local url=$2
    local max_attempts=60
    local attempt=1

    echo -e "${YELLOW}⏳ Waiting for $service_name to be ready...${NC}"
    
    while [ $attempt -le $max_attempts ]; do
        if curl -f $url 2>/dev/null; then
            echo -e "${GREEN}✅ $service_name is ready!${NC}"
            return 0
        fi
        
        echo "   Attempt $attempt/$max_attempts - $service_name not ready yet..."
        sleep 5
        attempt=$((attempt + 1))
    done
    
    echo -e "${RED}❌ $service_name failed to start after $max_attempts attempts${NC}"
    return 1
}

# Aguardar Kafka Connect
wait_for_service "Kafka Connect" "http://localhost:8083/connectors"

# Verificar se Schema Registry está configurado no docker-compose
echo -e "${BLUE}🔍 Checking Schema Registry availability...${NC}"
if curl -f http://localhost:8081/subjects 2>/dev/null; then
    echo -e "${GREEN}✅ Schema Registry is available${NC}"
else
    echo -e "${YELLOW}⚠️ Schema Registry not available, continuing without it${NC}"
fi

# Configurar PostgreSQL para replicação lógica
echo -e "${BLUE}🐘 Configuring PostgreSQL for logical replication...${NC}"
docker exec postgres_db psql -U postgres -d ecommerce -c "
  ALTER SYSTEM SET wal_level = logical;
  SELECT pg_reload_conf();
"

# Aguardar um pouco para o PostgreSQL processar a configuração
sleep 5

# Criar publicação e slot de replicação
echo -e "${BLUE}📡 Creating publication and replication slot...${NC}"
docker exec postgres_db psql -U postgres -d ecommerce -c "
  DROP PUBLICATION IF EXISTS debezium_publication;
  CREATE PUBLICATION debezium_publication FOR TABLE product, stock, sale;
  
  SELECT pg_drop_replication_slot('debezium_slot') WHERE EXISTS (
    SELECT 1 FROM pg_replication_slots WHERE slot_name = 'debezium_slot'
  );
  SELECT pg_create_logical_replication_slot('debezium_slot', 'pgoutput');
"

# Verificar se o conector já existe e removê-lo se necessário
echo -e "${BLUE}🔍 Checking for existing connector...${NC}"
if curl -s http://localhost:8083/connectors/postgres-source-connector/status 2>/dev/null | grep -q "RUNNING\|FAILED\|PAUSED"; then
    echo -e "${YELLOW}🗑️ Removing existing connector...${NC}"
    curl -X DELETE http://localhost:8083/connectors/postgres-source-connector
    sleep 5
fi

# Criar conector Debezium
echo -e "${BLUE}🔗 Creating Debezium PostgreSQL source connector...${NC}"
curl -X POST http://localhost:8083/connectors \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "postgres-source-connector",
    "config": {
      "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
      "tasks.max": "1",
      "database.hostname": "postgres",
      "database.port": "5432",
      "database.user": "postgres",
      "database.password": "postgres",
      "database.dbname": "ecommerce",
      "topic.prefix": "ecommerce",
      "table.include.list": "public.product,public.stock,public.sale",
      "plugin.name": "pgoutput",
      "slot.name": "debezium_slot",
      "publication.name": "debezium_publication",
      "key.converter": "org.apache.kafka.connect.json.JsonConverter",
      "value.converter": "org.apache.kafka.connect.json.JsonConverter",
      "key.converter.schemas.enable": "false",
      "value.converter.schemas.enable": "false",
      "transforms": "unwrap",
      "transforms.unwrap.type": "io.debezium.transforms.ExtractNewRecordState",
      "transforms.unwrap.drop.tombstones": "false",
      "transforms.unwrap.delete.handling.mode": "rewrite",
      "transforms.unwrap.add.fields": "op,ts_ms",
      "topic.creation.enable": "true",
      "topic.creation.default.replication.factor": 1,
      "topic.creation.default.partitions": 1,
      "snapshot.mode": "initial"
    }
  }'

echo ""
echo -e "${YELLOW}⏳ Waiting for connector to be created...${NC}"
sleep 10

# Verificar status do conector
echo -e "${BLUE}📊 Checking connector status...${NC}"
connector_status=$(curl -s http://localhost:8083/connectors/postgres-source-connector/status)
echo "$connector_status" | jq '.' 2>/dev/null || echo "$connector_status"

# Verificar se o conector está rodando
if echo "$connector_status" | grep -q '"state":"RUNNING"'; then
    echo -e "${GREEN}✅ Connector is running successfully!${NC}"
else
    echo -e "${RED}❌ Connector is not running. Check the status above.${NC}"
    
    # Mostrar logs do conector em caso de erro
    echo -e "${BLUE}📋 Connector tasks status:${NC}"
    curl -s http://localhost:8083/connectors/postgres-source-connector/tasks | jq '.' 2>/dev/null || echo "Could not retrieve tasks status"
fi

# Aguardar um pouco para os tópicos serem criados
sleep 10

# Listar tópicos Kafka criados
echo ""
echo -e "${BLUE}📋 Kafka topics created:${NC}"
topics=$(docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list 2>/dev/null | grep ecommerce || echo "No ecommerce topics found yet")
echo "$topics"

# Verificar se os tópicos foram criados
if echo "$topics" | grep -q "ecommerce.public"; then
    echo -e "${GREEN}✅ CDC topics created successfully!${NC}"
else
    echo -e "${YELLOW}⚠️ CDC topics not found yet. They will be created when data changes occur.${NC}"
fi

echo ""
echo -e "${GREEN}✅ Kafka Connect setup completed!${NC}"
echo ""
echo -e "${BLUE}🔍 To monitor:${NC}"
echo "  - Connector status: curl http://localhost:8083/connectors/postgres-source-connector/status"
echo "  - Connector config: curl http://localhost:8083/connectors/postgres-source-connector/config"
echo "  - Kafka topics: docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list"
echo "  - Consumer messages: docker exec kafka kafka-console-consumer --bootstrap-server localhost:9092 --topic ecommerce.public.sale --from-beginning"
echo ""
echo -e "${BLUE}🧪 Test CDC:${NC}"
echo "  - Insert data into PostgreSQL and watch the Kafka topics for changes"
echo "  - Use the microservices to create sales and see the events flow through Kafka"
echo ""
echo -e "${BLUE}📊 Expected topics:${NC}"
echo "  - ecommerce.public.product"
echo "  - ecommerce.public.stock"
echo "  - ecommerce.public.sale"