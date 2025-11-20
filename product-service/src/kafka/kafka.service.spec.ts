import { Test, TestingModule } from '@nestjs/testing';
import { KafkaService } from './kafka.service';

// Mock KafkaJS
const mockProducer = {
  connect: jest.fn(),
  disconnect: jest.fn(),
  send: jest.fn(),
};

const mockConsumer = {
  connect: jest.fn(),
  disconnect: jest.fn(),
  subscribe: jest.fn(),
  run: jest.fn(),
};

const mockKafka = {
  producer: jest.fn(() => mockProducer),
  consumer: jest.fn(() => mockConsumer),
};

jest.mock('kafkajs', () => ({
  Kafka: jest.fn(() => mockKafka),
}));

describe('KafkaService', () => {
  let service: KafkaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [KafkaService],
    }).compile();

    service = module.get<KafkaService>(KafkaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('onModuleInit', () => {
    it('should connect producer and consumer', async () => {
      await service.onModuleInit();

      expect(mockProducer.connect).toHaveBeenCalled();
      expect(mockConsumer.connect).toHaveBeenCalled();
    });
  });

  describe('onModuleDestroy', () => {
    it('should disconnect producer and consumer', async () => {
      await service.onModuleDestroy();

      expect(mockProducer.disconnect).toHaveBeenCalled();
      expect(mockConsumer.disconnect).toHaveBeenCalled();
    });
  });

  describe('sendMessage', () => {
    it('should send message to Kafka topic', async () => {
      const topic = 'test-topic';
      const message = { id: 1, data: 'test' };

      mockProducer.send.mockResolvedValue({});

      await service.sendMessage(topic, message);

      expect(mockProducer.send).toHaveBeenCalledWith({
        topic,
        messages: [
          {
            key: '1',
            value: JSON.stringify(message),
          },
        ],
      });
    });

    it('should handle send message error', async () => {
      const topic = 'test-topic';
      const message = { id: 1, data: 'test' };
      const error = new Error('Kafka error');

      mockProducer.send.mockRejectedValue(error);

      await expect(service.sendMessage(topic, message)).rejects.toThrow(error);
    });
  });

  describe('subscribe', () => {
    it('should subscribe to Kafka topic', async () => {
      const topic = 'test-topic';
      const callback = jest.fn();

      mockConsumer.subscribe.mockResolvedValue({});
      mockConsumer.run.mockResolvedValue({});

      await service.subscribe(topic, callback);

      expect(mockConsumer.subscribe).toHaveBeenCalledWith({
        topic,
        fromBeginning: true,
      });
      expect(mockConsumer.run).toHaveBeenCalled();
    });

    it('should handle subscribe error', async () => {
      const topic = 'test-topic';
      const callback = jest.fn();
      const error = new Error('Subscribe error');

      mockConsumer.subscribe.mockRejectedValue(error);

      await expect(service.subscribe(topic, callback)).rejects.toThrow(error);
    });

    it('should process received messages', async () => {
      const topic = 'test-topic';
      const callback = jest.fn();
      const message = { id: 1, data: 'test' };

      mockConsumer.subscribe.mockResolvedValue({});
      mockConsumer.run.mockImplementation(({ eachMessage }) => {
        // Simulate message processing
        eachMessage({
          topic,
          partition: 0,
          message: {
            value: Buffer.from(JSON.stringify(message)),
          },
        });
      });

      await service.subscribe(topic, callback);

      expect(callback).toHaveBeenCalledWith(message);
    });
  });
});