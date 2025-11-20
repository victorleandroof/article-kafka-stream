#!/bin/bash

echo "🚀 Starting E-commerce Microservices..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Função para verificar se um serviço está rodando
check_service() {
    local service_name=$1
    local port=$2
    local max_attempts=30
    local attempt=1

    echo -e "${YELLOW}⏳ Waiting for $service_name to be ready on port $port...${NC}"
    
    while [ $attempt -le $max_attempts ]; do
        if nc -z localhost $port 2>/dev/null; then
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

# Função para verificar se um endpoint HTTP está respondendo
check_http_service() {
    local service_name=$1
    local url=$2
    local max_attempts=30
    local attempt=1

    echo -e "${YELLOW}⏳ Waiting for $service_name to be ready at $url...${NC}"
    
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

# Parar serviços existentes
echo -e "${BLUE}🛑 Stopping existing services...${NC}"
docker-compose down

# Iniciar infraestrutura básica
echo -e "${BLUE}🏗️  Starting basic infrastructure...${NC}"
docker-compose up -d postgres zookeeper

# Aguardar PostgreSQL e Zookeeper
check_service "PostgreSQL" 5432
check_service "Zookeeper" 2181

# Iniciar Kafka
echo -e "${BLUE}🔗 Starting Kafka...${NC}"
docker-compose up -d kafka

# Aguardar Kafka
check_service "Kafka" 9092

# Criar tópicos manualmente
echo -e "${BLUE}📋 Creating Kafka topics...${NC}"
chmod +x create-topics.sh
./create-topics.sh

# Iniciar Kafka Connect
echo -e "${BLUE}🔌 Starting Kafka Connect...${NC}"
docker-compose up -d kafka-connect

# Aguardar Kafka Connect
check_http_service "Kafka Connect" "http://localhost:8083/connectors"

# Iniciar KSQL
echo -e "${BLUE}📊 Starting KSQL...${NC}"
docker-compose up -d ksqldb-server ksqldb-cli

# Aguardar KSQL
check_http_service "KSQL Server" "http://localhost:8088/info"

# Configurar CDC
echo -e "${BLUE}⚙️  Setting up Change Data Capture...${NC}"
chmod +x setup-kafka-connect.sh
./setup-kafka-connect.sh

# Verificar se node_modules existem e instalar dependências se necessário
echo -e "${BLUE}📦 Checking dependencies...${NC}"

if [ ! -d "product-service/node_modules" ]; then
    echo "   Installing Product Service dependencies..."
    cd product-service
    npm install
    cd ..
fi

if [ ! -d "sale-service/node_modules" ]; then
    echo "   Installing Sale Service dependencies..."
    cd sale-service
    npm install
    cd ..
fi

# Criar arquivos .env se não existirem
if [ ! -f "product-service/.env" ]; then
    echo -e "${BLUE}📝 Creating Product Service .env file...${NC}"
    cp product-service/.env.example product-service/.env
fi

if [ ! -f "sale-service/.env" ]; then
    echo -e "${BLUE}📝 Creating Sale Service .env file...${NC}"
    cp sale-service/.env.example sale-service/.env
fi

echo ""
echo -e "${GREEN}🎉 Infrastructure is ready!${NC}"
echo ""
echo -e "${YELLOW}🚀 Now starting microservices...${NC}"
echo ""

# Aguardar um pouco mais para garantir que tudo esteja estável
sleep 10

# Iniciar microserviços em background
echo -e "${BLUE}🚀 Starting Product Service...${NC}"
cd product-service
npm run start:dev > ../product-service.log 2>&1 &
PRODUCT_PID=$!
cd ..

echo -e "${BLUE}🚀 Starting Sale Service...${NC}"
cd sale-service
npm run start:dev > ../sale-service.log 2>&1 &
SALE_PID=$!
cd ..

# Aguardar microserviços
echo -e "${YELLOW}⏳ Waiting for microservices to start...${NC}"
sleep 20

# Verificar se os microserviços estão rodando
if check_service "Product Service" 3001; then
    PRODUCT_RUNNING=true
else
    PRODUCT_RUNNING=false
fi

if check_service "Sale Service" 3002; then
    SALE_RUNNING=true
else
    SALE_RUNNING=false
fi

echo ""
echo -e "${GREEN}🎉 Setup completed!${NC}"
echo ""
echo -e "${BLUE}📋 Service Status:${NC}"
echo "=================================="

if [ "$PRODUCT_RUNNING" = true ]; then
    echo -e "${GREEN}✅ Product Service: http://localhost:3001${NC}"
else
    echo -e "${RED}❌ Product Service: Failed to start (check product-service.log)${NC}"
fi

if [ "$SALE_RUNNING" = true ]; then
    echo -e "${GREEN}✅ Sale Service: http://localhost:3002${NC}"
else
    echo -e "${RED}❌ Sale Service: Failed to start (check sale-service.log)${NC}"
fi

echo -e "${GREEN}✅ Kafka Connect: http://localhost:8083${NC}"
echo -e "${GREEN}✅ KSQL Server: http://localhost:8088${NC}"
echo ""
echo -e "${BLUE}🧪 Test the services:${NC}"
echo "  curl http://localhost:3001/products"
echo "  curl -X POST http://localhost:3002/sales -H 'Content-Type: application/json' -d '{\"productId\":1,\"quantity\":1,\"customerEmail\":\"test@example.com\"}'"
echo ""
echo -e "${BLUE}📊 Monitor logs:${NC}"
echo "  tail -f product-service.log"
echo "  tail -f sale-service.log"
echo "  docker-compose logs -f kafka-connect"
echo ""
echo -e "${BLUE}🛑 To stop all services:${NC}"
echo "  kill $PRODUCT_PID $SALE_PID"
echo "  docker-compose down"
echo ""

# Salvar PIDs para facilitar o stop
echo "$PRODUCT_PID" > product-service.pid
echo "$SALE_PID" > sale-service.pid

echo -e "${YELLOW}💡 PIDs saved to *.pid files for easy cleanup${NC}"
echo ""
echo -e "${BLUE}🔍 Debug commands:${NC}"
echo "  - Check Kafka topics: docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list"
echo "  - Check connector status: curl http://localhost:8083/connectors/postgres-source-connector/status"
echo "  - Check KSQL streams: curl -X POST http://localhost:8088/ksql -H 'Content-Type: application/vnd.ksql.v1+json' -d '{\"ksql\":\"SHOW STREAMS;\"}'"
echo "  - Monitor CDC events: docker exec kafka kafka-console-consumer --bootstrap-server localhost:9092 --topic ecommerce.public.sale --from-beginning"