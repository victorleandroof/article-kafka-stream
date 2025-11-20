import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { Stock } from '../stock/entities/stock.entity';
import { KsqlService } from '../kafka/ksql.service';
import { ProductResponseDto } from './dto/product-response.dto';
import { plainToClass } from 'class-transformer';

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(Stock)
    private stockRepository: Repository<Stock>,
    private ksqlService: KsqlService,
  ) {}

  async findAll(): Promise<ProductResponseDto[]> {
    try {
      // Buscar produtos do banco de dados
      const products = await this.productRepository.find({
        relations: ['stock'],
      });

      // Enriquecer com dados em tempo real do KSQL
      const enrichedProducts = await Promise.all(
        products.map(async (product) => {
          let stockData = {
            quantity: product.stock?.quantity || 0,
            reservedQuantity: product.stock?.reservedQuantity || 0,
          };

          try {
            // Tentar obter dados em tempo real do KSQL
            const ksqlResult = await this.ksqlService.getCurrentStock(product.id);
            if (ksqlResult && ksqlResult.length > 0 && ksqlResult[0].row) {
              const row = ksqlResult[0].row;
              stockData = {
                quantity: row.QUANTITY || 0,
                reservedQuantity: row.RESERVED_QUANTITY || 0,
              };
            }
          } catch (error) {
            console.warn(`Failed to get real-time stock for product ${product.id}, using database data:`, error.message);
          }

          return {
            ...product,
            availableQuantity: Math.max(0, stockData.quantity - stockData.reservedQuantity),
            reservedQuantity: stockData.reservedQuantity,
            totalQuantity: stockData.quantity,
          };
        })
      );

      return plainToClass(ProductResponseDto, enrichedProducts, {
        excludeExtraneousValues: true,
      });
    } catch (error) {
      console.error('Error fetching products:', error);
      throw error;
    }
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: ['stock'],
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    let stockData = {
      quantity: product.stock?.quantity || 0,
      reservedQuantity: product.stock?.reservedQuantity || 0,
    };

    try {
      // Tentar obter dados em tempo real do KSQL
      const ksqlResult = await this.ksqlService.getCurrentStock(product.id);
      if (ksqlResult && ksqlResult.length > 0 && ksqlResult[0].row) {
        const row = ksqlResult[0].row;
        stockData = {
          quantity: row.QUANTITY || 0,
          reservedQuantity: row.RESERVED_QUANTITY || 0,
        };
      }
    } catch (error) {
      console.warn(`Failed to get real-time stock for product ${product.id}, using database data:`, error.message);
    }

    const enrichedProduct = {
      ...product,
      availableQuantity: Math.max(0, stockData.quantity - stockData.reservedQuantity),
      reservedQuantity: stockData.reservedQuantity,
      totalQuantity: stockData.quantity,
    };

    return plainToClass(ProductResponseDto, enrichedProduct, {
      excludeExtraneousValues: true,
    });
  }

  async getStockUpdates(): Promise<any> {
    try {
      return await this.ksqlService.getStockUpdates();
    } catch (error) {
      console.error('Error getting stock updates:', error);
      throw error;
    }
  }
}