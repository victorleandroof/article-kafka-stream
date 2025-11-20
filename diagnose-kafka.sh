#!/bin/bash

echo "🔍 Kafka Infrastructure Diagnostic Tool"
echo "======================================="

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Função para verificar se um container está rodando
check_container() {
    local container_name=$1
    local status=$(docker ps --filter "name=$container_name" --format "{{.Status}}" 2>/dev/null)
    
    if [ -n "$status" ]; then
        echo -e "${GREEN}✅ $container_name: $status${NC}"
        return 0
    else
        echo -e "${RED}❌ $container_name: Not running${NC}"
        return 1
    fi
}

# Função para verificar conectividade de rede
check_network_connectivity() {
    local service_name=$1
    local host=$2
    local port=$3
    
    if docker exec kafka nc -z $host $port 2>/dev/null; then
        echo -e "${GREEN}✅ $service_name: Network connectivity OK${NC}"
        return 0
    else
        echo -e "${RED}❌ $service_name: Cannot connect to $host:$port${NC}"
        return 1
    fi
}

# Função para verificar endpoint HTTP
check_http_endpoint() {
    local service_name=$1
    local url=$2
    
    if curl -f $url 2>/dev/null >/dev/null; then
        echo -e "${GREEN}✅ $service_name: HTTP endpoint responding${NC}"
        return 0
    else
        echo -e "${RED}❌ $service_name: HTTP endpoint not responding at $url${NC}"
        return 1
    fi
}

echo -e "${BLUE}1. Container Status${NC}"
echo "==================="
check_container "zookeeper"
check_container "kafka"
check_container "schema-registry"
check_container "kafka-connect"
check_container "ksqldb-server"
check_container "postgres_db"

echo ""
echo -e "${BLUE}2. Network Connectivity (from Kafka container)${NC}"
echo "=============================================="
if docker ps --filter "name=kafka" --format "{{.Names}}" | grep -q kafka; then
    check_network_connectivity "Zookeeper" "zookeeper" "2181"
    check_network_connectivity "PostgreSQL" "postgres" "5432"
    check_network_connectivity "Schema Registry" "schema-registry" "8081"
else
    echo -e "${RED}❌ Kafka container not running - cannot test network connectivity${NC}"
fi

echo ""
echo -e "${BLUE}3. HTTP Endpoints${NC}"
echo "================="
check_http_endpoint "Schema Registry" "http://localhost:8081/subjects"
check_http_endpoint "Kafka Connect" "http://localhost:8083/connectors"
check_http_endpoint "KSQL Server" "http://localhost:8088/info"

echo ""
echo -e "${BLUE}4. Kafka Broker Status${NC}"
echo "======================"
if docker ps --filter "name=kafka" --format "{{.Names}}" | grep -q kafka; then
    echo "Checking Kafka broker metadata..."
    if docker exec kafka kafka-broker-api-versions --bootstrap-server localhost:9092 2>/dev/null | grep -q "id:"; then
        echo -e "${GREEN}✅ Kafka broker is responding${NC}"
        
        echo ""
        echo "Kafka topics:"
        docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list 2>/dev/null || echo -e "${YELLOW}⚠️ Could not list topics${NC}"
    else
        echo -e "${RED}❌ Kafka broker is not responding${NC}"
    fi
else
    echo -e "${RED}❌ Kafka container not running${NC}"
fi

echo ""
echo -e "${BLUE}5. Container Logs (last 10 lines)${NC}"
echo "=================================="

for container in zookeeper kafka schema-registry kafka-connect; do
    if docker ps --filter "name=$container" --format "{{.Names}}" | grep -q $container; then
        echo -e "${YELLOW}--- $container logs ---${NC}"
        docker logs $container --tail 10 2>/dev/null || echo "Could not retrieve logs"
        echo ""
    fi
done

echo ""
echo -e "${BLUE}6. Docker Network Information${NC}"
echo "============================="
echo "Docker networks:"
docker network ls | grep -E "(ecommerce|bridge|default)"

echo ""
echo "Container network details:"
for container in zookeeper kafka schema-registry kafka-connect postgres_db; do
    if docker ps --filter "name=$container" --format "{{.Names}}" | grep -q $container; then
        echo -e "${YELLOW}$container:${NC}"
        docker inspect $container --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' 2>/dev/null || echo "  Could not get IP"
    fi
done

echo ""
echo -e "${BLUE}7. Port Bindings${NC}"
echo "================"
echo "Checking if ports are bound correctly:"
netstat -tlnp 2>/dev/null | grep -E "(2181|9092|8081|8083|8088|5432)" || ss -tlnp 2>/dev/null | grep -E "(2181|9092|8081|8083|8088|5432)" || echo "Could not check port bindings (netstat/ss not available)"

echo ""
echo -e "${BLUE}8. Recommendations${NC}"
echo "=================="

# Check if any containers are not running
if ! docker ps --filter "name=zookeeper" --format "{{.Names}}" | grep -q zookeeper; then
    echo -e "${YELLOW}💡 Start Zookeeper first: docker-compose up -d zookeeper${NC}"
fi

if ! docker ps --filter "name=kafka" --format "{{.Names}}" | grep -q kafka; then
    echo -e "${YELLOW}💡 Start Kafka after Zookeeper: docker-compose up -d kafka${NC}"
fi

if ! docker ps --filter "name=schema-registry" --format "{{.Names}}" | grep -q schema-registry; then
    echo -e "${YELLOW}💡 Start Schema Registry after Kafka: docker-compose up -d schema-registry${NC}"
fi

echo ""
echo -e "${BLUE}9. Quick Fix Commands${NC}"
echo "===================="
echo "To restart the entire stack:"
echo "  docker-compose down && docker-compose up -d"
echo ""
echo "To restart just Kafka components:"
echo "  docker-compose restart zookeeper kafka schema-registry"
echo ""
echo "To view real-time logs:"
echo "  docker-compose logs -f kafka"
echo "  docker-compose logs -f schema-registry"
echo ""
echo "To clean up and start fresh:"
echo "  docker-compose down -v && docker-compose up -d"

echo ""
echo -e "${GREEN}🏁 Diagnostic completed!${NC}"