#!/bin/bash

echo "🧪 Testing E-commerce Microservices..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Função para testar endpoint
test_endpoint() {
    local name=$1
    local url=$2
    local method=${3:-GET}
    local data=$4

    echo -e "${BLUE}🔍 Testing $name...${NC}"
    
    if [ "$method" = "GET" ]; then
        response=$(curl -s -w "%{http_code}" "$url")
        http_code="${response: -3}"
        body="${response%???}"
    else
        response=$(curl -s -w "%{http_code}" -X "$method" -H "Content-Type: application/json" -d "$data" "$url")
        http_code="${response: -3}"
        body="${response%???}"
    fi

    if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
        echo -e "${GREEN}✅ $name: OK (HTTP $http_code)${NC}"
        if [ ! -z "$body" ] && [ "$body" != "null" ]; then
            echo "   Response: $body"
        fi
        return 0
    else
        echo -e "${RED}❌ $name: FAILED (HTTP $http_code)${NC}"
        echo "   Response: $body"
        return 1
    fi
}

echo ""
echo -e "${BLUE}📋 Testing Infrastructure...${NC}"
echo "=================================="

# Testar Kafka
echo -e "${BLUE}🔍 Testing Kafka topics...${NC}"
topics=$(docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list 2>/dev/null)
if echo "$topics" | grep -q "ecommerce.public"; then
    echo -e "${GREEN}✅ Kafka topics created${NC}"
    echo "$topics" | grep "ecommerce.public"
else
    echo -e "${RED}❌ Kafka topics not found${NC}"
fi

# Testar Kafka Connect
test_endpoint "Kafka Connect" "http://localhost:8083/connectors"

# Testar KSQL
test_endpoint "KSQL Server" "http://localhost:8088/info"

# Testar conector Debezium
echo -e "${BLUE}🔍 Testing Debezium connector...${NC}"
connector_status=$(curl -s http://localhost:8083/connectors/postgres-source-connector/status 2>/dev/null)
if echo "$connector_status" | grep -q '"state":"RUNNING"'; then
    echo -e "${GREEN}✅ Debezium connector is running${NC}"
else
    echo -e "${RED}❌ Debezium connector is not running${NC}"
    echo "   Status: $connector_status"
fi

echo ""
echo -e "${BLUE}📋 Testing Microservices...${NC}"
echo "=================================="

# Testar Product Service
test_endpoint "Product Service Health" "http://localhost:3001/health"
test_endpoint "Product Service - List Products" "http://localhost:3001/products"

# Testar Sale Service
test_endpoint "Sale Service Health" "http://localhost:3002/health"
test_endpoint "Sale Service - List Sales" "http://localhost:3002/sales"

echo ""
echo -e "${BLUE}📋 Testing End-to-End Flow...${NC}"
echo "=================================="

# Criar um produto
echo -e "${BLUE}🔍 Creating a test product...${NC}"
product_data='{"name":"Test Product","description":"A test product","price":29.99,"category":"test"}'
test_endpoint "Create Product" "http://localhost:3001/products" "POST" "$product_data"

# Aguardar um pouco
sleep 2

# Listar produtos novamente
test_endpoint "List Products After Creation" "http://localhost:3001/products"

# Criar uma venda
echo -e "${BLUE}🔍 Creating a test sale...${NC}"
sale_data='{"productId":1,"quantity":2,"customerEmail":"test@example.com"}'
test_endpoint "Create Sale" "http://localhost:3002/sales" "POST" "$sale_data"

# Aguardar um pouco
sleep 2

# Listar vendas
test_endpoint "List Sales After Creation" "http://localhost:3002/sales"

echo ""
echo -e "${BLUE}📋 Testing Kafka Events...${NC}"
echo "=================================="

# Verificar eventos no Kafka
echo -e "${BLUE}🔍 Checking Kafka events...${NC}"
echo "   Consuming messages from ecommerce.public.sale topic (timeout 10s)..."

timeout 10s docker exec kafka kafka-console-consumer \
    --bootstrap-server localhost:9092 \
    --topic ecommerce.public.sale \
    --from-beginning \
    --max-messages 5 2>/dev/null || echo "   No messages or timeout reached"

echo ""
echo -e "${GREEN}🎉 Testing completed!${NC}"
echo ""
echo -e "${BLUE}💡 Manual verification commands:${NC}"
echo "  - Monitor sale events: docker exec kafka kafka-console-consumer --bootstrap-server localhost:9092 --topic ecommerce.public.sale --from-beginning"
echo "  - Check KSQL streams: curl -X POST http://localhost:8088/ksql -H 'Content-Type: application/vnd.ksql.v1+json' -d '{\"ksql\":\"SHOW STREAMS;\"}'"
echo "  - Check connector status: curl http://localhost:8083/connectors/postgres-source-connector/status | jq"