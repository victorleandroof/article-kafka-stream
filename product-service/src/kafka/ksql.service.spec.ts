import { Test, TestingModule } from '@nestjs/testing';
import { KsqlService } from './ksql.service';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('KsqlService', () => {
  let service: KsqlService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [KsqlService],
    }).compile();

    service = module.get<KsqlService>(KsqlService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('executeQuery', () => {
    it('should execute KSQL query successfully', async () => {
      const query = 'SELECT * FROM test_stream;';
      const mockResponse = { data: [{ row: { id: 1 } }] };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const result = await service.executeQuery(query);

      expect(result).toEqual(mockResponse.data);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'http://localhost:8088/ksql',
        {
          ksql: query,
          streamsProperties: {},
        },
        {
          headers: {
            'Content-Type': 'application/vnd.ksql.v1+json; charset=utf-8',
          },
        }
      );
    });

    it('should handle KSQL query error', async () => {
      const query = 'INVALID QUERY;';
      const error = new Error('KSQL error');

      mockedAxios.post.mockRejectedValue(error);

      await expect(service.executeQuery(query)).rejects.toThrow(error);
    });
  });

  describe('getStockUpdates', () => {
    it('should get stock updates', async () => {
      const mockResponse = { data: [{ row: { product_id: 1, quantity: 10 } }] };
      mockedAxios.post.mockResolvedValue(mockResponse);

      const result = await service.getStockUpdates();

      expect(result).toEqual(mockResponse.data);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'http://localhost:8088/ksql',
        expect.objectContaining({
          ksql: expect.stringContaining('SELECT'),
        }),
        expect.any(Object)
      );
    });
  });

  describe('getCurrentStock', () => {
    it('should get current stock for product', async () => {
      const productId = 1;
      const mockResponse = { data: [{ row: { product_id: 1, quantity: 10 } }] };
      mockedAxios.post.mockResolvedValue(mockResponse);

      const result = await service.getCurrentStock(productId);

      expect(result).toEqual(mockResponse.data);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'http://localhost:8088/ksql',
        expect.objectContaining({
          ksql: expect.stringContaining(`WHERE product_id = ${productId}`),
        }),
        expect.any(Object)
      );
    });
  });

  describe('initializeStreamsAndTables', () => {
    it('should initialize streams and tables successfully', async () => {
      mockedAxios.post.mockResolvedValue({ data: {} });

      await service.initializeStreamsAndTables();

      // Should call executeQuery 3 times (stock stream, stock table, sale stream)
      expect(mockedAxios.post).toHaveBeenCalledTimes(3);
    });

    it('should handle initialization errors gracefully', async () => {
      mockedAxios.post.mockRejectedValue(new Error('KSQL error'));

      // Should not throw error
      await expect(service.initializeStreamsAndTables()).resolves.not.toThrow();
    });
  });
});