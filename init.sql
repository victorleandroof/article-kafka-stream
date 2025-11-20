-- Criação das tabelas
CREATE TABLE IF NOT EXISTS product (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES product(id),
    quantity INTEGER NOT NULL DEFAULT 0,
    reserved_quantity INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sale (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES product(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    customer_email VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inserir dados de exemplo
INSERT INTO product (name, description, price) VALUES 
('Smartphone Samsung Galaxy', 'Smartphone com 128GB de armazenamento', 1299.99),
('Notebook Dell Inspiron', 'Notebook com Intel i5 e 8GB RAM', 2499.99),
('Fone de Ouvido Bluetooth', 'Fone sem fio com cancelamento de ruído', 299.99),
('Mouse Gamer RGB', 'Mouse óptico com iluminação RGB', 89.99),
('Teclado Mecânico', 'Teclado mecânico com switches blue', 199.99);

INSERT INTO stock (product_id, quantity) VALUES 
(1, 50),
(2, 25),
(3, 100),
(4, 75),
(5, 30);

-- Função para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers para atualizar updated_at
CREATE TRIGGER update_product_updated_at BEFORE UPDATE ON product
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_stock_updated_at BEFORE UPDATE ON stock
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sale_updated_at BEFORE UPDATE ON sale
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Habilitar replicação lógica para Kafka Connect
ALTER TABLE product REPLICA IDENTITY FULL;
ALTER TABLE stock REPLICA IDENTITY FULL;
ALTER TABLE sale REPLICA IDENTITY FULL;