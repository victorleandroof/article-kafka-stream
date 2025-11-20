import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class KsqlService {
  private readonly ksqlUrl = 'http://localhost:8088';

  async executeQuery(query: string): Promise<any> {
    try {
      console.log('Executing KSQL query:', query);
      
      const response = await axios.post(`${this.ksqlUrl}/ksql`, {
        ksql: query,
        streamsProperties: {}
      }, {
        headers: {
          'Content-Type': 'application/vnd.ksql.v1+json; charset=utf-8'
        }
      });
      
      console.log('KSQL query response:', response.data);
      return response.data;
    } catch (error) {
      console.error('Error executing KSQL query:', query);
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
      }
      throw error;
    }
  }

  async getStockUpdates(): Promise<any> {
    const query = `
      SELECT 
        product_id,
        quantity,
        reserved_quantity,
        ROWTIME as update_time
      FROM stock_stream 
      EMIT CHANGES;
    `;
    
    return this.executeQuery(query);
  }

  async getCurrentStock(productId: number): Promise<any> {
    const query = `
      SELECT 
        product_id,
        quantity,
        reserved_quantity
      FROM stock_table 
      WHERE product_id = ${productId};
    `;
    
    return this.executeQuery(query);
  }

  async checkTopicExists(topicName: string): Promise<boolean> {
    try {
      const query = `SHOW TOPICS;`;
      const result = await this.executeQuery(query);
      
      // Verificar se o tópico existe na resposta
      if (result && result[0] && result[0].topics) {
        return result[0].topics.some((topic: any) => topic.name === topicName);
      }
      
      return false;
    } catch (error) {
      console.error('Error checking topic existence:', error);
      return false;
    }
  }

  async initializeStreamsAndTables(): Promise<void> {
    try {
      console.log('Initializing KSQL streams and tables...');

      // Verificar se os tópicos existem primeiro
      const stockTopicExists = await this.checkTopicExists('ecommerce.public.stock');
      const saleTopicExists = await this.checkTopicExists('ecommerce.public.sale');

      console.log('Stock topic exists:', stockTopicExists);
      console.log('Sale topic exists:', saleTopicExists);

      // Criar stream para stock apenas se o tópico existir
      if (stockTopicExists) {
        const createStockStream = `
          CREATE STREAM IF NOT EXISTS stock_stream (
            id INT,
            product_id INT,
            quantity INT,
            reserved_quantity INT,
            created_at STRING,
            updated_at STRING,
            op STRING,
            ts_ms BIGINT
          ) WITH (
            KAFKA_TOPIC='ecommerce.public.stock',
            VALUE_FORMAT='JSON'
          );
        `;

        // Criar tabela para stock (para consultas de estado atual)
        const createStockTable = `
          CREATE TABLE IF NOT EXISTS stock_table AS
          SELECT 
            product_id,
            LATEST_BY_OFFSET(quantity) as quantity,
            LATEST_BY_OFFSET(reserved_quantity) as reserved_quantity,
            LATEST_BY_OFFSET(updated_at) as last_updated
          FROM stock_stream
          WHERE op != 'd'
          GROUP BY product_id
          EMIT CHANGES;
        `;

        await this.executeQuery(createStockStream);
        console.log('Stock stream created successfully');
        
        await this.executeQuery(createStockTable);
        console.log('Stock table created successfully');
      } else {
        console.warn('Stock topic does not exist yet, skipping stock stream creation');
      }

      // Criar stream para sales apenas se o tópico existir
      if (saleTopicExists) {
        const createSaleStream = `
          CREATE STREAM IF NOT EXISTS sale_stream (
            id INT,
            product_id INT,
            quantity INT,
            unit_price DECIMAL(10,2),
            total_price DECIMAL(10,2),
            customer_email STRING,
            status STRING,
            created_at STRING,
            updated_at STRING,
            op STRING,
            ts_ms BIGINT
          ) WITH (
            KAFKA_TOPIC='ecommerce.public.sale',
            VALUE_FORMAT='JSON'
          );
        `;

        await this.executeQuery(createSaleStream);
        console.log('Sale stream created successfully');
      } else {
        console.warn('Sale topic does not exist yet, skipping sale stream creation');
      }

      console.log('KSQL streams and tables initialization completed');
    } catch (error) {
      console.error('Error initializing KSQL streams and tables:', error);
      // Não relançar o erro para não impedir a inicialização do serviço
      console.warn('Continuing without KSQL initialization - streams will be created when topics are available');
    }
  }

  async listStreams(): Promise<any> {
    try {
      const query = `SHOW STREAMS;`;
      return await this.executeQuery(query);
    } catch (error) {
      console.error('Error listing streams:', error);
      return null;
    }
  }

  async listTables(): Promise<any> {
    try {
      const query = `SHOW TABLES;`;
      return await this.executeQuery(query);
    } catch (error) {
      console.error('Error listing tables:', error);
      return null;
    }
  }
}import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class KsqlService {
  private readonly ksqlUrl = 'http://localhost:8088';

  async executeQuery(query: string): Promise<any> {
    try {
      console.log('Executing KSQL query:', query);
      
      const response = await axios.post(`${this.ksqlUrl}/ksql`, {
        ksql: query,
        streamsProperties: {}
      }, {
        headers: {
          'Content-Type': 'application/vnd.ksql.v1+json; charset=utf-8'
        }
      });
      
      console.log('KSQL query response:', response.data);
      return response.data;
    } catch (error) {
      console.error('Error executing KSQL query:', query);
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
      }
      throw error;
    }
  }

  async getStockUpdates(): Promise<any> {
    const query = `
      SELECT 
        product_id,
        quantity,
        reserved_quantity,
        ROWTIME as update_time
      FROM stock_stream 
      EMIT CHANGES;
    `;
    
    return this.executeQuery(query);
  }

  async getCurrentStock(productId: number): Promise<any> {
    const query = `
      SELECT 
        product_id,
        quantity,
        reserved_quantity
      FROM stock_table 
      WHERE product_id = ${productId};
    `;
    
    return this.executeQuery(query);
  }

  async checkTopicExists(topicName: string): Promise<boolean> {
    try {
      const query = `SHOW TOPICS;`;
      const result = await this.executeQuery(query);
      
      // Verificar se o tópico existe na resposta
      if (result && result[0] && result[0].topics) {
        return result[0].topics.some((topic: any) => topic.name === topicName);
      }
      
      return false;
    } catch (error) {
      console.error('Error checking topic existence:', error);
      return false;
    }
  }

  async initializeStreamsAndTables(): Promise<void> {
    try {
      console.log('Initializing KSQL streams and tables...');

      // Verificar se os tópicos existem primeiro
      const stockTopicExists = await this.checkTopicExists('ecommerce.public.stock');
      const saleTopicExists = await this.checkTopicExists('ecommerce.public.sale');

      console.log('Stock topic exists:', stockTopicExists);
      console.log('Sale topic exists:', saleTopicExists);

      // Criar stream para stock apenas se o tópico existir
      if (stockTopicExists) {
        const createStockStream = `
          CREATE STREAM IF NOT EXISTS stock_stream (
            id INT,
            product_id INT,
            quantity INT,
            reserved_quantity INT,
            created_at STRING,
            updated_at STRING,
            op STRING,
            ts_ms BIGINT
          ) WITH (
            KAFKA_TOPIC='ecommerce.public.stock',
            VALUE_FORMAT='JSON'
          );
        `;

        // Criar tabela para stock (para consultas de estado atual)
        const createStockTable = `
          CREATE TABLE IF NOT EXISTS stock_table AS
          SELECT 
            product_id,
            LATEST_BY_OFFSET(quantity) as quantity,
            LATEST_BY_OFFSET(reserved_quantity) as reserved_quantity,
            LATEST_BY_OFFSET(updated_at) as last_updated
          FROM stock_stream
          WHERE op != 'd'
          GROUP BY product_id
          EMIT CHANGES;
        `;

        await this.executeQuery(createStockStream);
        console.log('Stock stream created successfully');
        
        await this.executeQuery(createStockTable);
        console.log('Stock table created successfully');
      } else {
        console.warn('Stock topic does not exist yet, skipping stock stream creation');
      }

      // Criar stream para sales apenas se o tópico existir
      if (saleTopicExists) {
        const createSaleStream = `
          CREATE STREAM IF NOT EXISTS sale_stream (
            id INT,
            product_id INT,
            quantity INT,
            unit_price DECIMAL(10,2),
            total_price DECIMAL(10,2),
            customer_email STRING,
            status STRING,
            created_at STRING,
            updated_at STRING,
            op STRING,
            ts_ms BIGINT
          ) WITH (
            KAFKA_TOPIC='ecommerce.public.sale',
            VALUE_FORMAT='JSON'
          );
        `;

        await this.executeQuery(createSaleStream);
        console.log('Sale stream created successfully');
      } else {
        console.warn('Sale topic does not exist yet, skipping sale stream creation');
      }

      console.log('KSQL streams and tables initialization completed');
    } catch (error) {
      console.error('Error initializing KSQL streams and tables:', error);
      // Não relançar o erro para não impedir a inicialização do serviço
      console.warn('Continuing without KSQL initialization - streams will be created when topics are available');
    }
  }

  async listStreams(): Promise<any> {
    try {
      const query = `SHOW STREAMS;`;
      return await this.executeQuery(query);
    } catch (error) {
      console.error('Error listing streams:', error);
      return null;
    }
  }

  async listTables(): Promise<any> {
    try {
      const query = `SHOW TABLES;`;
      return await this.executeQuery(query);
    } catch (error) {
      console.error('Error listing tables:', error);
      return null;
    }
  }
}