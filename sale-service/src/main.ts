import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // Configurar validação global
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  // Configurar CORS
  app.enableCors();

  // Configurar microserviço Kafka
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: 'sale-service',
        brokers: ['localhost:9092'],
      },
      consumer: {
        groupId: 'sale-consumer-group',
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(3002);
  
  console.log('Sale Service is running on port 3002');
}
bootstrap();