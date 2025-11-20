#!/bin/bash

echo "🛑 Stopping E-commerce Microservices..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Parar microserviços usando PIDs salvos
if [ -f "product-service.pid" ]; then
    PRODUCT_PID=$(cat product-service.pid)
    if kill -0 $PRODUCT_PID 2>/dev/null; then
        echo -e "${YELLOW}🛑 Stopping Product Service (PID: $PRODUCT_PID)...${NC}"
        kill $PRODUCT_PID
    fi
    rm -f product-service.pid
fi

if [ -f "sale-service.pid" ]; then
    SALE_PID=$(cat sale-service.pid)
    if kill -0 $SALE_PID 2>/dev/null; then
        echo -e "${YELLOW}🛑 Stopping Sale Service (PID: $SALE_PID)...${NC}"
        kill $SALE_PID
    fi
    rm -f sale-service.pid
fi

# Parar qualquer processo Node.js relacionado aos serviços
echo -e "${YELLOW}🔍 Stopping any remaining Node.js processes...${NC}"
pkill -f "nest start" 2>/dev/null || true
pkill -f "product-service" 2>/dev/null || true
pkill -f "sale-service" 2>/dev/null || true

# Parar containers Docker
echo -e "${YELLOW}🐳 Stopping Docker containers...${NC}"
docker-compose down

# Limpar logs
echo -e "${YELLOW}🧹 Cleaning up log files...${NC}"
rm -f product-service.log sale-service.log

echo -e "${GREEN}✅ All services stopped successfully!${NC}"
echo ""
echo -e "${YELLOW}💡 To start again, run: ./start-services.sh${NC}"