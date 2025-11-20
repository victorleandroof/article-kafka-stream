import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StockService } from './stock.service';
import { Stock } from './entities/stock.entity';
import { KafkaService } from '../kafka/kafka.service';
import { KsqlService } from '../kafka/ksql.service';

describe('StockService', () => {
  let service: StockService;
  let stockRepository: Repository<Stock>;
  let kafkaService: KafkaService;
  let ksqlService: KsqlService;

  const mockStock = {
    id: 1,
    productId: 1,
    quantity: 10,
    reservedQuantity: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockStockRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockKafkaService = {
    subscribe: jest.fn(),
    sendMessage: jest.fn(),
  };

  const mockKsqlService = {
    initializeStreamsAndTables: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StockService,
        {
          provide: getRepositoryToken(Stock),
          useValue: mockStockRepository,
        },
        {
          provide: KafkaService,
          useValue: mockKafkaService,
        },
        {
          provide: KsqlService,
          useValue: mockKsqlService,
        },
      ],
    }).compile();

    service = module.get<StockService>(StockService);
    stockRepository = module.get<Repository<Stock>>(getRepositoryToken(Stock));
    kafkaService = module.get<KafkaService>(KafkaService);
    ksqlService = module.get<KsqlService>(KsqlService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('updateStock', () => {
    it('should update stock quantity', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({ ...mockStock, quantity: 8 });

      const result = await service.updateStock(1, -2);

      expect(result.quantity).toBe(8);
      expect(mockStockRepository.save).toHaveBeenCalledWith({
        ...mockStock,
        quantity: 8,
      });
    });

    it('should not allow negative stock', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({ ...mockStock, quantity: 0 });

      const result = await service.updateStock(1, -15);

      expect(result.quantity).toBe(0);
    });

    it('should throw error when stock not found', async () => {
      mockStockRepository.findOne.mockResolvedValue(null);

      await expect(service.updateStock(999, -2)).rejects.toThrow(
        'Stock not found for product 999'
      );
    });
  });

  describe('reserveStock', () => {
    it('should reserve stock when available', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({
        ...mockStock,
        reservedQuantity: 5,
      });

      const result = await service.reserveStock(1, 3);

      expect(result).toBe(true);
      expect(mockStockRepository.save).toHaveBeenCalledWith({
        ...mockStock,
        reservedQuantity: 5,
      });
    });

    it('should not reserve stock when insufficient quantity', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);

      const result = await service.reserveStock(1, 10); // available: 8, requested: 10

      expect(result).toBe(false);
      expect(mockStockRepository.save).not.toHaveBeenCalled();
    });

    it('should return false when stock not found', async () => {
      mockStockRepository.findOne.mockResolvedValue(null);

      const result = await service.reserveStock(999, 1);

      expect(result).toBe(false);
    });
  });

  describe('releaseReservedStock', () => {
    it('should release reserved stock', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({
        ...mockStock,
        reservedQuantity: 0,
      });

      await service.releaseReservedStock(1, 2);

      expect(mockStockRepository.save).toHaveBeenCalledWith({
        ...mockStock,
        reservedQuantity: 0,
      });
    });

    it('should not allow negative reserved quantity', async () => {
      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({
        ...mockStock,
        reservedQuantity: 0,
      });

      await service.releaseReservedStock(1, 5);

      expect(mockStockRepository.save).toHaveBeenCalledWith({
        ...mockStock,
        reservedQuantity: 0,
      });
    });

    it('should handle stock not found gracefully', async () => {
      mockStockRepository.findOne.mockResolvedValue(null);

      await expect(service.releaseReservedStock(999, 1)).resolves.not.toThrow();
    });
  });

  describe('handleSaleEvent', () => {
    it('should process completed sale event', async () => {
      const saleEvent = {
        payload: {
          after: {
            product_id: 1,
            quantity: 2,
            status: 'completed',
          },
        },
      };

      mockStockRepository.findOne.mockResolvedValue(mockStock);
      mockStockRepository.save.mockResolvedValue({ ...mockStock, quantity: 8 });

      // Simulate the private method call
      await (service as any).handleSaleEvent(saleEvent);

      expect(mockStockRepository.save).toHaveBeenCalledWith({
        ...mockStock,
        quantity: 8,
      });
    });

    it('should ignore non-completed sale events', async () => {
      const saleEvent = {
        payload: {
          after: {
            product_id: 1,
            quantity: 2,
            status: 'pending',
          },
        },
      };

      await (service as any).handleSaleEvent(saleEvent);

      expect(mockStockRepository.save).not.toHaveBeenCalled();
    });
  });
});