import { IsNumber, IsPositive, IsEmail, IsOptional, Min } from 'class-validator';

export class CreateSaleDto {
  @IsNumber()
  @IsPositive()
  productId: number;

  @IsNumber()
  @Min(1)
  quantity: number;

  @IsEmail()
  @IsOptional()
  customerEmail?: string;
}