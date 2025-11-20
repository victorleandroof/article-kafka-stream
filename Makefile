.PHONY: help install start stop test clean logs status

# Default target
help:
	@echo "🚀 E-commerce Microservices Commands"
	@echo "===================================="
	@echo ""
	@echo "📦 Setup:"
	@echo "  make install    - Install all dependencies"
	@echo "  make start      - Start all services"
	@echo "  make stop       - Stop all services"
	@echo ""
	@echo "🧪 Testing:"
	@echo "  make test       - Run all tests"
	@echo "  make test-unit  - Run unit tests only"
	@echo "  make test-cov   - Run tests with coverage"
	@echo ""
	@echo "🔧 Development:"
	@echo "  make logs       - Show service logs"
	@echo "  make status     - Check service status"
	@echo "  make clean      - Clean up containers and volumes"
	@echo ""
	@echo "📊 Monitoring:"
	@echo "  make kafka-topics - List Kafka topics"
	@echo "  make ksql-cli     - Open KSQL CLI"
	@echo ""

# Install dependencies
install:
	@echo "📦 Installing dependencies..."
	@cd product-service && npm install
	@cd sale-service && npm install
	@echo "✅ Dependencies installed!"

# Start all services
start:
	@echo "🚀 Starting all services..."
	@./start-services.sh

# Stop all services
stop:
	@echo "🛑 Stopping all services..."
	@docker-compose down
	@pkill -f "nest start" || true
	@echo "✅ All services stopped!"

# Run all tests
test:
	@echo "🧪 Running all tests..."
	@chmod +x test-all.sh
	@./test-all.sh

# Run unit tests only
test-unit:
	@echo "🔬 Running unit tests..."
	@cd product-service && npm test
	@cd sale-service && npm test

# Run tests with coverage
test-cov:
	@echo "📊 Running tests with coverage..."
	@cd product-service && npm run test:cov
	@cd sale-service && npm run test:cov

# Show logs
logs:
	@echo "📋 Service logs:"
	@echo "=================="
	@echo "🐘 PostgreSQL logs:"
	@docker logs postgres_db --tail 20
	@echo ""
	@echo "🔗 Kafka logs:"
	@docker logs kafka --tail 20
	@echo ""
	@echo "📊 KSQL logs:"
	@docker logs ksqldb-server --tail 20

# Check service status
status:
	@echo "📊 Service Status:"
	@echo "=================="
	@echo "🐘 PostgreSQL:"
	@docker ps --filter "name=postgres_db" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
	@echo ""
	@echo "🔗 Kafka:"
	@docker ps --filter "name=kafka" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
	@echo ""
	@echo "📊 KSQL:"
	@docker ps --filter "name=ksqldb" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
	@echo ""
	@echo "🌐 Microservices:"
	@curl -s http://localhost:3001/products > /dev/null && echo "✅ Product Service (3001) - Running" || echo "❌ Product Service (3001) - Not responding"
	@curl -s http://localhost:3002/sales > /dev/null && echo "✅ Sale Service (3002) - Running" || echo "❌ Sale Service (3002) - Not responding"

# Clean up
clean:
	@echo "🧹 Cleaning up..."
	@docker-compose down -v
	@docker system prune -f
	@echo "✅ Cleanup completed!"

# List Kafka topics
kafka-topics:
	@echo "📋 Kafka Topics:"
	@docker exec kafka kafka-topics --bootstrap-server localhost:9092 --list

# Open KSQL CLI
ksql-cli:
	@echo "🔍 Opening KSQL CLI..."
	@docker exec -it ksqldb-cli ksql http://ksqldb-server:8088

# Setup CDC
setup-cdc:
	@echo "⚙️ Setting up Change Data Capture..."
	@chmod +x setup-kafka-connect.sh
	@./setup-kafka-connect.sh

# Development mode - start services in development
dev:
	@echo "🔧 Starting in development mode..."
	@docker-compose up -d postgres kafka zookeeper schema-registry kafka-connect ksqldb-server
	@make setup-cdc
	@echo "🚀 Infrastructure ready! Start microservices manually:"
	@echo "  cd product-service && npm run start:dev"
	@echo "  cd sale-service && npm run start:dev"