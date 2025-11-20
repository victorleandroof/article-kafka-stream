import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Sale, SaleStatus } from './entities/sale.entity';
import { CreateSaleDto } from './dto/create-sale.dto';
import { SaleResponseDto } from './dto/sale-response.dto';
import { KafkaService } from '../kafka/kafka.service';
import { plainToClass } from 'class-transformer';
import axios from 'axios';

@Injectable()
export class SaleService {
  constructor(
    @InjectRepository(Sale)
    private saleRepository: Repository<Sale>,
    private kafkaService: KafkaService,
    private dataSource: DataSource,
  ) {}

  async create(createSaleDto: CreateSaleDto): Promise<SaleResponseDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Verificar se o produto existe e obter informações
      const product = await this.getProductInfo(createSaleDto.productId);
      if (!product) {
        throw new NotFoundException(`Product with ID ${createSaleDto.productId} not found`);
      }

      // 2. Verificar disponibilidade de estoque
      const stockAvailable = await this.checkStockAvailability(
        createSaleDto.productId,
        createSaleDto.quantity
      );

      if (!stockAvailable) {
        throw new BadRequestException('Insufficient stock for this product');
      }

      // 3. Reservar estoque
      await this.reserveStock(createSaleDto.productId, createSaleDto.quantity);

      // 4. Calcular preços
      const unitPrice = product.price;
      const totalPrice = unitPrice * createSaleDto.quantity;

      // 5. Criar venda
      const sale = this.saleRepository.create({
        productId: createSaleDto.productId,
        quantity: createSaleDto.quantity,
        unitPrice,
        totalPrice,
        customerEmail: createSaleDto.customerEmail,
        status: SaleStatus.PROCESSING,
      });

      const savedSale = await queryRunner.manager.save(sale);

      // 6. Simular processamento de pagamento
      const paymentSuccess = await this.processPayment(savedSale);

      if (paymentSuccess) {
        // 7. Atualizar status para completado
        savedSale.status = SaleStatus.COMPLETED;
        await queryRunner.manager.save(savedSale);

        // 8. Confirmar transação
        await queryRunner.commitTransaction();

        // 9. Enviar evento para Kafka (será capturado pelo CDC)
        console.log(`Sale ${savedSale.id} completed successfully`);

        return plainToClass(SaleResponseDto, savedSale, {
          excludeExtraneousValues: true,
        });
      } else {
        // Pagamento falhou
        savedSale.status = SaleStatus.FAILED;
        await queryRunner.manager.save(savedSale);
        
        // Liberar estoque reservado
        await this.releaseReservedStock(createSaleDto.productId, createSaleDto.quantity);
        
        await queryRunner.commitTransaction();
        
        throw new BadRequestException('Payment processing failed');
      }
    } catch (error) {
      await queryRunner.rollbackTransaction();
      
      // Liberar estoque reservado em caso de erro
      try {
        await this.releaseReservedStock(createSaleDto.productId, createSaleDto.quantity);
      } catch (releaseError) {
        console.error('Error releasing reserved stock:', releaseError);
      }
      
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAll(): Promise<SaleResponseDto[]> {
    const sales = await this.saleRepository.find({
      order: { createdAt: 'DESC' },
    });

    return plainToClass(SaleResponseDto, sales, {
      excludeExtraneousValues: true,
    });
  }

  async findOne(id: number): Promise<SaleResponseDto> {
    const sale = await this.saleRepository.findOne({
      where: { id },
    });

    if (!sale) {
      throw new NotFoundException(`Sale with ID ${id} not found`);
    }

    return plainToClass(SaleResponseDto, sale, {
      excludeExtraneousValues: true,
    });
  }

  private async getProductInfo(productId: number): Promise<any> {
    try {
      const response = await axios.get(`http://localhost:3001/products/${productId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching product info:', error);
      return null;
    }
  }

  private async checkStockAvailability(productId: number, quantity: number): Promise<boolean> {
    try {
      const product = await this.getProductInfo(productId);
      return product && product.availableQuantity >= quantity;
    } catch (error) {
      console.error('Error checking stock availability:', error);
      return false;
    }
  }

  private async reserveStock(productId: number, quantity: number): Promise<void> {
    try {
      await axios.post(`http://localhost:3001/stock/reserve`, {
        productId,
        quantity,
      });
    } catch (error) {
      console.error('Error reserving stock:', error);
      throw new BadRequestException('Failed to reserve stock');
    }
  }

  private async releaseReservedStock(productId: number, quantity: number): Promise<void> {
    try {
      await axios.post(`http://localhost:3001/stock/release`, {
        productId,
        quantity,
      });
    } catch (error) {
      console.error('Error releasing reserved stock:', error);
    }
  }

  private async processPayment(sale: Sale): Promise<boolean> {
    // Simular processamento de pagamento
    // Em um cenário real, aqui seria integrado com um gateway de pagamento
    return new Promise((resolve) => {
      setTimeout(() => {
        // 90% de chance de sucesso para simulação
        const success = Math.random() > 0.1;
        console.log(`Payment processing for sale ${sale.id}: ${success ? 'SUCCESS' : 'FAILED'}`);
        resolve(success);
      }, 1000);
    });
  }
}