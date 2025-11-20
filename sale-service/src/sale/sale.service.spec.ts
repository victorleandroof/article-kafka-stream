import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner } from 'typeorm';
import { SaleService } from './sale.service';
import { Sale, SaleStatus } from './entities/sale.entity';
import { KafkaService } from '../kafka/kafka.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('SaleService', () => {
  let service: SaleService;
  let saleRepository: Repository<Sale>;
  let dataSource: DataSource;
  let kafkaService: KafkaService;
  let queryRunner: QueryRunner;

  const mockSale = {
    id: 1,
    productId: 1,
    quantity: 2,
    unitPrice: 99.99,
    totalPrice: 199.98,
    customerEmail: 'test@example.com',
    status: SaleStatus.COMPLETED,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockProduct = {
    id: 1,
    name: 'Test Product',
    price: 99.99,
    availableQuantity: 10,
  };

  const mockSaleRepository = {
    create: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockKafkaService = {
    sendMessage: jest.fn(),
  };

  const mockQueryRunner = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      save: jest.fn(),
    },
  };

  const mockDataSource = {
    createQueryRunner: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SaleService,
        {
          provide: getRepositoryToken(Sale),
          useValue: mockSaleRepository,
        },
        {
          provide: KafkaService,
          useValue: mockKafkaService,
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
      ],
    }).compile();

    service = module.get<SaleService>(SaleService);
    saleRepository = module.get<Repository<Sale>>(getRepositoryToken(Sale));
    kafkaService = module.get<KafkaService>(KafkaService);
    dataSource = module.get<DataSource>(DataSource);

    mockDataSource.createQueryRunner.mockReturnValue(mockQueryRunner);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createSaleDto = {
      productId: 1,
      quantity: 2,
      customerEmail: 'test@example.com',
    };

    beforeEach(() => {
      // Mock axios calls
      mockedAxios.get.mockResolvedValue({ data: mockProduct });
      mockedAxios.post.mockResolvedValue({ data: { success: true } });

      // Mock repository methods
      mockSaleRepository.create.mockReturnValue(mockSale);
      mockQueryRunner.manager.save.mockResolvedValue(mockSale);

      // Mock payment processing
      jest.spyOn(service as any, 'processPayment').mockResolvedValue(true);
    });

    it('should create a sale successfully', async () => {
      const result = await service.create(createSaleDto);

      expect(result).toMatchObject({
        id: 1,
        productId: 1,
        quantity: 2,
        status: SaleStatus.COMPLETED,
      });

      expect(mockQueryRunner.connect).toHaveBeenCalled();
      expect(mockQueryRunner.startTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.release).toHaveBeenCalled();
    });

    it('should throw NotFoundException when product not found', async () => {
      mockedAxios.get.mockResolvedValue({ data: null });

      await expect(service.create(createSaleDto)).rejects.toThrow(NotFoundException);
      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
    });

    it('should throw BadRequestException when insufficient stock', async () => {
      mockedAxios.get.mockResolvedValue({
        data: { ...mockProduct, availableQuantity: 1 },
      });

      await expect(service.create(createSaleDto)).rejects.toThrow(BadRequestException);
      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
    });

    it('should handle payment failure', async () => {
      jest.spyOn(service as any, 'processPayment').mockResolvedValue(false);

      await expect(service.create(createSaleDto)).rejects.toThrow(
        'Payment processing failed'
      );
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
    });

    it('should rollback transaction on error', async () => {
      mockQueryRunner.manager.save.mockRejectedValue(new Error('Database error'));

      await expect(service.create(createSaleDto)).rejects.toThrow('Database error');
      expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return all sales', async () => {
      mockSaleRepository.find.mockResolvedValue([mockSale]);

      const result = await service.findAll();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 1,
        productId: 1,
        quantity: 2,
      });
      expect(mockSaleRepository.find).toHaveBeenCalledWith({
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('findOne', () => {
    it('should return a sale by id', async () => {
      mockSaleRepository.findOne.mockResolvedValue(mockSale);

      const result = await service.findOne(1);

      expect(result).toMatchObject({
        id: 1,
        productId: 1,
      });
      expect(mockSaleRepository.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should throw NotFoundException when sale not found', async () => {
      mockSaleRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('private methods', () => {
    it('should get product info successfully', async () => {
      mockedAxios.get.mockResolvedValue({ data: mockProduct });

      const result = await (service as any).getProductInfo(1);

      expect(result).toEqual(mockProduct);
      expect(mockedAxios.get).toHaveBeenCalledWith('http://localhost:3001/products/1');
    });

    it('should return null when product info fails', async () => {
      mockedAxios.get.mockRejectedValue(new Error('Network error'));

      const result = await (service as any).getProductInfo(1);

      expect(result).toBeNull();
    });

    it('should check stock availability', async () => {
      mockedAxios.get.mockResolvedValue({ data: mockProduct });

      const result = await (service as any).checkStockAvailability(1, 5);

      expect(result).toBe(true);
    });

    it('should return false for insufficient stock', async () => {
      mockedAxios.get.mockResolvedValue({
        data: { ...mockProduct, availableQuantity: 1 },
      });

      const result = await (service as any).checkStockAvailability(1, 5);

      expect(result).toBe(false);
    });

    it('should reserve stock successfully', async () => {
      mockedAxios.post.mockResolvedValue({ data: { success: true } });

      await expect(
        (service as any).reserveStock(1, 2)
      ).resolves.not.toThrow();

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'http://localhost:3001/stock/reserve',
        { productId: 1, quantity: 2 }
      );
    });

    it('should throw error when stock reservation fails', async () => {
      mockedAxios.post.mockRejectedValue(new Error('Network error'));

      await expect((service as any).reserveStock(1, 2)).rejects.toThrow(
        'Failed to reserve stock'
      );
    });

    it('should process payment with random success', async () => {
      // Mock Math.random to return success
      jest.spyOn(Math, 'random').mockReturnValue(0.5);

      const result = await (service as any).processPayment(mockSale);

      expect(result).toBe(true);
    });
  });
});