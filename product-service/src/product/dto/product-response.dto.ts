import { Expose, Transform } from 'class-transformer';

export class ProductResponseDto {
  @Expose()
  id: number;

  @Expose()
  name: string;

  @Expose()
  description: string;

  @Expose()
  @Transform(({ value }) => parseFloat(value))
  price: number;

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  @Expose()
  availableQuantity: number;

  @Expose()
  reservedQuantity: number;

  @Expose()
  totalQuantity: number;
}