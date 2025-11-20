import { Module } from '@nestjs/common';
import { KafkaService } from './kafka.service';
import { KsqlService } from './ksql.service';

@Module({
  providers: [KafkaService, KsqlService],
  exports: [KafkaService, KsqlService],
})
export class KafkaModule {}