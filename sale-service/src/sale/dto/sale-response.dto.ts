import { Expose, Transform } from 'class-transformer';
import { SaleStatus } from '../entities/sale.entity';

export class SaleResponseDto {
  @Expose()
  id: number;

  @Expose()
  productId: number;

  @Expose()
  quantity: number;

  @Expose()
  @Transform(({ value }) => parseFloat(value))
  unitPrice: number;

  @Expose()
  @Transform(({ value }) => parseFloat(value))
  totalPrice: number;

  @Expose()
  customerEmail: string;

  @Expose()
  status: SaleStatus;

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;
}