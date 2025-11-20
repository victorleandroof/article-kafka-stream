#!/bin/bash

echo "🧪 Running all tests for E-commerce Microservices..."

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Função para executar testes
run_tests() {
    local service_name=$1
    local service_dir=$2
    
    echo ""
    echo -e "${YELLOW}📦 Testing $service_name...${NC}"
    echo "=================================="
    
    cd $service_dir
    
    # Verificar se node_modules existe
    if [ ! -d "node_modules" ]; then
        echo "📦 Installing dependencies for $service_name..."
        npm install
    fi
    
    # Executar testes unitários
    echo "🔬 Running unit tests..."
    if npm test; then
        echo -e "${GREEN}✅ Unit tests passed for $service_name${NC}"
    else
        echo -e "${RED}❌ Unit tests failed for $service_name${NC}"
        cd ..
        return 1
    fi
    
    # Executar testes com coverage
    echo "📊 Running tests with coverage..."
    if npm run test:cov; then
        echo -e "${GREEN}✅ Coverage tests passed for $service_name${NC}"
    else
        echo -e "${RED}❌ Coverage tests failed for $service_name${NC}"
        cd ..
        return 1
    fi
    
    cd ..
    return 0
}

# Executar testes para Product Service
if run_tests "Product Service" "product-service"; then
    PRODUCT_TESTS_PASSED=true
else
    PRODUCT_TESTS_PASSED=false
fi

# Executar testes para Sale Service
if run_tests "Sale Service" "sale-service"; then
    SALE_TESTS_PASSED=true
else
    SALE_TESTS_PASSED=false
fi

# Resumo dos resultados
echo ""
echo "📋 Test Results Summary"
echo "======================="

if [ "$PRODUCT_TESTS_PASSED" = true ]; then
    echo -e "${GREEN}✅ Product Service: All tests passed${NC}"
else
    echo -e "${RED}❌ Product Service: Tests failed${NC}"
fi

if [ "$SALE_TESTS_PASSED" = true ]; then
    echo -e "${GREEN}✅ Sale Service: All tests passed${NC}"
else
    echo -e "${RED}❌ Sale Service: Tests failed${NC}"
fi

echo ""

# Verificar se todos os testes passaram
if [ "$PRODUCT_TESTS_PASSED" = true ] && [ "$SALE_TESTS_PASSED" = true ]; then
    echo -e "${GREEN}🎉 All tests passed successfully!${NC}"
    exit 0
else
    echo -e "${RED}💥 Some tests failed. Please check the output above.${NC}"
    exit 1
fi