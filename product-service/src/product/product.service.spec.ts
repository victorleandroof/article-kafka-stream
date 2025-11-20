import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductService } from './product.service';
import { Product } from './entities/product.entity';
import { Stock } from '../stock/entities/stock.entity';
import { KsqlService } from '../kafka/ksql.service';
import { NotFoundException } from '@nestjs/common';

describe('ProductService', () => {
  let service: ProductService;
  let productRepository: Repository<Product>;
  let stockRepository: Repository<Stock>;
  let ksqlService: KsqlService;

  const mockProduct = {
    id: 1,
    name: 'Test Product',
    description: 'Test Description',
    price: 99.99,
    createdAt: new Date(),
    updatedAt: new Date(),
    stock: {
      id: 1,
      productId: 1,
      quantity: 10,
      reservedQuantity: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };

  const mockProductRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockStockRepository = {
    findOne: jest.fn(),
  };

  const mockKsqlService = {
    getCurrentStock: jest.fn(),
    getStockUpdates: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductService,
        {
          provide: getRepositoryToken(Product),
          useValue: mockProductRepository,
        },
        {
          provide: getRepositoryToken(Stock),
          useValue: mockStockRepository,
        },
        {
          provide: KsqlService,
          useValue: mockKsqlService,
        },
      ],
    }).compile();

    service = module.get<ProductService>(ProductService);
    productRepository = module.get<Repository<Product>>(getRepositoryToken(Product));
    stockRepository = module.get<Repository<Stock>>(getRepositoryToken(Stock));
    ksqlService = module.get<KsqlService>(KsqlService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all products with stock information', async () => {
      mockProductRepository.find.mockResolvedValue([mockProduct]);
      mockKsqlService.getCurrentStock.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 1,
        name: 'Test Product',
        availableQuantity: 8, // 10 - 2
        reservedQuantity: 2,
        totalQuantity: 10,
      });
      expect(mockProductRepository.find).toHaveBeenCalledWith({
        relations: ['stock'],
      });
    });

    it('should use KSQL data when available', async () => {
      mockProductRepository.find.mockResolvedValue([mockProduct]);
      mockKsqlService.getCurrentStock.mockResolvedValue([
        {
          row: {
            QUANTITY: 15,
            RESERVED_QUANTITY: 3,
          },
        },
      ]);

      const result = await service.findAll();

      expect(result[0]).toMatchObject({
        availableQuantity: 12, // 15 - 3
        reservedQuantity: 3,
        totalQuantity: 15,
      });
    });

    it('should fallback to database data when KSQL fails', async () => {
      mockProductRepository.find.mockResolvedValue([mockProduct]);
      mockKsqlService.getCurrentStock.mockRejectedValue(new Error('KSQL error'));

      const result = await service.findAll();

      expect(result[0]).toMatchObject({
        availableQuantity: 8, // fallback to database data
        reservedQuantity: 2,
        totalQuantity: 10,
      });
    });
  });

  describe('findOne', () => {
    it('should return a product by id', async () => {
      mockProductRepository.findOne.mockResolvedValue(mockProduct);
      mockKsqlService.getCurrentStock.mockResolvedValue([]);

      const result = await service.findOne(1);

      expect(result).toMatchObject({
        id: 1,
        name: 'Test Product',
        availableQuantity: 8,
      });
      expect(mockProductRepository.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: ['stock'],
      });
    });

    it('should throw NotFoundException when product not found', async () => {
      mockProductRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getStockUpdates', () => {
    it('should return stock updates from KSQL', async () => {
      const mockUpdates = [{ productId: 1, quantity: 10 }];
      mockKsqlService.getStockUpdates.mockResolvedValue(mockUpdates);

      const result = await service.getStockUpdates();

      expect(result).toEqual(mockUpdates);
      expect(mockKsqlService.getStockUpdates).toHaveBeenCalled();
    });

    it('should throw error when KSQL service fails', async () => {
      mockKsqlService.getStockUpdates.mockRejectedValue(new Error('KSQL error'));

      await expect(service.getStockUpdates()).rejects.toThrow('KSQL error');
    });
  });
});