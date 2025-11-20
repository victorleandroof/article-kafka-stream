#!/bin/bash

echo "🔧 Creating Kafka topics manually..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Função para criar tópico se não existir
create_topic_if_not_exists() {
    local topic_name=$1
    local partitions=${2:-1}
    local replication_factor=${3:-1}

    echo -e "${BLUE}📋 Checking if topic '$topic_name' exists...${NC}"
    
    if docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list | grep -q "^${topic_name}$"; then
        echo -e "${GREEN}✅ Topic '$topic_name' already exists${NC}"
    else
        echo -e "${YELLOW}🔨 Creating topic '$topic_name'...${NC}"
        docker exec kafka kafka-topics --bootstrap-server localhost:9092 \
            --create \
            --topic "$topic_name" \
            --partitions "$partitions" \
            --replication-factor "$replication_factor"
        
        if [ $? -eq 0 ]; then
            echo -e "${GREEN}✅ Topic '$topic_name' created successfully${NC}"
        else
            echo -e "${RED}❌ Failed to create topic '$topic_name'${NC}"
        fi
    fi
}

# Aguardar Kafka estar pronto
echo -e "${YELLOW}⏳ Waiting for Kafka to be ready...${NC}"
while ! docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list >/dev/null 2>&1; do
    echo "   Kafka not ready yet, waiting..."
    sleep 2
done

echo -e "${GREEN}✅ Kafka is ready!${NC}"

# Criar tópicos necessários
create_topic_if_not_exists "ecommerce.public.product" 3 1
create_topic_if_not_exists "ecommerce.public.stock" 3 1
create_topic_if_not_exists "ecommerce.public.sale" 3 1

# Listar todos os tópicos
echo ""
echo -e "${BLUE}📋 All Kafka topics:${NC}"
docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

echo ""
echo -e "${GREEN}✅ Topic creation completed!${NC}"