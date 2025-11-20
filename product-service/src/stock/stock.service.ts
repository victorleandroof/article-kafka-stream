import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Stock } from './entities/stock.entity';
import { KafkaService } from '../kafka/kafka.service';
import { KsqlService } from '../kafka/ksql.service';

@Injectable()
export class StockService implements OnModuleInit {
  constructor(
    @InjectRepository(Stock)
    private stockRepository: Repository<Stock>,
    private kafkaService: KafkaService,
    private ksqlService: KsqlService,
  ) {}

  async onModuleInit() {
    try {
      console.log('Initializing Stock Service...');
      
      // Inicializar streams e tabelas KSQL
      await this.ksqlService.initializeStreamsAndTables();
      
      // Aguardar um pouco para garantir que os tópicos estejam disponíveis
      setTimeout(async () => {
        try {
          // Subscrever aos eventos de venda para atualizar estoque
          await this.kafkaService.subscribe('ecommerce.public.sale', this.handleSaleEvent.bind(this));
          console.log('Subscribed to sale events successfully');
        } catch (error) {
          console.error('Error subscribing to sale events:', error);
        }
      }, 5000);
      
      console.log('Stock Service initialized successfully');
    } catch (error) {
      console.error('Error initializing Stock Service:', error);
      // Não relançar o erro para não impedir a inicialização do serviço
    }
  }

  private async handleSaleEvent(saleEvent: any) {
    try {
      console.log('Processing sale event:', saleEvent);
      
      // Verificar se é um evento de CDC do Debezium
      if (saleEvent.payload && saleEvent.payload.after) {
        const { after, op } = saleEvent.payload;
        
        // Só processar inserções e atualizações de vendas completadas
        if ((op === 'c' || op === 'u') && after.status === 'completed') {
          const { product_id, quantity } = after;
          
          // Atualizar estoque no banco de dados
          await this.updateStock(product_id, -quantity);
          
          console.log(`Stock updated for product ${product_id}: reduced by ${quantity}`);
        }
      } else {
        // Formato direto (não CDC)
        const { product_id, quantity, status } = saleEvent;
        if (status === 'completed') {
          await this.updateStock(product_id, -quantity);
          console.log(`Stock updated for product ${product_id}: reduced by ${quantity}`);
        }
      }
    } catch (error) {
      console.error('Error handling sale event:', error);
    }
  }

  async updateStock(productId: number, quantityChange: number): Promise<Stock> {
    const stock = await this.stockRepository.findOne({
      where: { productId },
    });

    if (!stock) {
      throw new Error(`Stock not found for product ${productId}`);
    }

    // Atualizar quantidade
    const newQuantity = Math.max(0, stock.quantity + quantityChange);
    stock.quantity = newQuantity;
    
    const updatedStock = await this.stockRepository.save(stock);
    
    console.log(`Stock updated: Product ${productId}, New quantity: ${newQuantity}`);
    
    return updatedStock;
  }

  async reserveStock(productId: number, quantity: number): Promise<boolean> {
    const stock = await this.stockRepository.findOne({
      where: { productId },
    });

    if (!stock) {
      console.error(`Stock not found for product ${productId}`);
      return false;
    }

    const availableQuantity = stock.quantity - stock.reservedQuantity;
    if (availableQuantity < quantity) {
      console.error(`Insufficient stock for product ${productId}. Available: ${availableQuantity}, Requested: ${quantity}`);
      return false;
    }

    stock.reservedQuantity += quantity;
    await this.stockRepository.save(stock);
    
    console.log(`Reserved ${quantity} units for product ${productId}`);
    return true;
  }

  async releaseReservedStock(productId: number, quantity: number): Promise<void> {
    const stock = await this.stockRepository.findOne({
      where: { productId },
    });

    if (stock) {
      stock.reservedQuantity = Math.max(0, stock.reservedQuantity - quantity);
      await this.stockRepository.save(stock);
      
      console.log(`Released ${quantity} reserved units for product ${productId}`);
    }
  }

  async getStock(productId: number): Promise<Stock | null> {
    return await this.stockRepository.findOne({
      where: { productId },
    });
  }

  async getAllStock(): Promise<Stock[]> {
    return await this.stockRepository.find();
  }

  async createStock(productId: number, quantity: number): Promise<Stock> {
    const existingStock = await this.stockRepository.findOne({
      where: { productId },
    });

    if (existingStock) {
      throw new Error(`Stock already exists for product ${productId}`);
    }

    const stock = this.stockRepository.create({
      productId,
      quantity,
      reservedQuantity: 0,
    });

    return await this.stockRepository.save(stock);
  }
}